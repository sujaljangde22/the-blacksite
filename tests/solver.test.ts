import { describe, expect, it } from 'vitest';
import { solve, usableThroughWalls, type Rooms, type SolveOptions, type View } from '../src/content/solver';
import type { RoomDef, RoomId } from '../src/core/types';

const files = import.meta.glob<Record<string, RoomDef>>('../src/content/rooms/{lab,storage,security,reactor,lift}.ts', { eager: true });
const rooms: Rooms = Object.fromEntries(Object.entries(files).map(([path, m]) => { const id = path.match(/(\w+)\.ts$/)![1]; return [id, m[id]]; }));
const lab: Rooms = { lab: rooms.lab! };

const has = (id: 'card1' | 'card2' | 'fuse' | 'wedge') => (v: View) => v.items.includes(id);
const flag = (f: View['flags'][number]) => (v: View) => v.flags.includes(f);
const inRoom = (r: RoomId) => (v: View) => v.room === r;
const without = (all: Rooms, room: RoomId, id: string): Rooms => ({ ...all, [room]: { ...all[room]!, objects: all[room]!.objects.filter((o) => o.id !== id) } });

describe('laboratory on its own', () => {
  const way = (o: SolveOptions) => solve(lab, o).found?.steps;
  it('never leaves the player without a working panel, or without a way out', () => {
    const r = solve(lab);
    expect(r.noPanel).toEqual([]);
    expect(r.noEnding).toEqual([]);
  });
  it('gives up the keycard through the front door, without the duct', () => {
    expect(way({ without: ['duct-ward', 'duct-office'], until: has('card1') })).toEqual(['start', 'lab-ward-door', 'lab-test-door', 'lab-office', 'card1']);
  });
  it('gives up the keycard through the duct, without either test wing door', () => {
    expect(way({ without: ['lab-office', 'lab-test-door'], until: has('card1') })).toEqual(['start', 'duct-ward', 'card1']);
  });
  it('opens Storage only with the keycard and the ward lit', () => {
    const steps = way({ until: inRoom('storage') })!;
    expect(steps.at(-1)).toBe('lab-storage');
    expect(way({ without: ['card1'], until: inRoom('storage') })).toBeUndefined();
    expect(way({ without: ['panel-lab'], until: inRoom('storage') })).toBeUndefined();
  });
  it('is caught out by a broken room', () => {
    const noPanel = solve(without(lab, 'lab', 'panel-lab'));
    expect(noPanel.noPanel.length).toBeGreaterThan(0);
    expect(noPanel.noEnding.length).toBeGreaterThan(0);
  });
});

describe.skipIf(Object.keys(rooms).length < 5)('the whole facility', () => {
  const full = solve(rooms);
  const way = (o: SolveOptions) => solve(rooms, o).found;

  it('looks at a real number of combinations', () => expect(full.configs).toBeGreaterThan(10_000));
  it('always has a way to a working panel', () => expect(full.noPanel).toEqual([]));
  it('can always still be finished', () => expect(full.noEnding).toEqual([]));
  it('has nothing that can be used through a wall', () => expect(usableThroughWalls(rooms)).toEqual([]));

  it('notices dead ends when a room is broken', () => {
    // With no panel at its entrance, Security traps anyone who crosses in the dark; with no crane, nobody finishes.
    expect(solve(without(rooms, 'storage', 'panel-storage')).noPanel.length).toBeGreaterThan(0);
    expect(solve(without(rooms, 'storage', 'crane')).noEnding.length).toBeGreaterThan(0);
  });

  describe('Storage to Security', () => {
    it('works with the code and no duct', () => {
      const f = way({ without: ['duct-cold', 'duct-check'], until: inRoom('security') })!;
      expect(f.steps.at(-1)).toBe('storage-security');
      expect(f.view.logs).toContain('log03');
    });
    it('works through the duct with the wedge, and not without it', () => {
      const f = way({ without: ['storage-security'], until: inRoom('security') })!;
      expect(f.steps.at(-1)).toBe('duct-cold');
      expect(f.view.wedged).toBe('storage-cold');
      expect(way({ without: ['storage-security', 'wedge'], until: inRoom('security') })).toBeNull();
    });
  });

  describe('Security', () => {
    const start: SolveOptions['from'] = { room: 'security', spawn: 'from-storage', zones: ['ward', 'cold', 'check'], items: ['card1'], flags: ['crane'], logs: ['log03'] };
    it('can be crossed lit, with the lasers shut off at the terminal', () => {
      const f = way({ from: start, onlyIf: (id, v) => id !== 'laser' || v.zones.includes('check'), until: flag('linked') })!;
      expect(f.steps).toContain('term-laser');
    });
    it('can be crossed dark, without the terminal', () => {
      const f = way({ from: start, without: ['term-laser'], until: flag('linked') })!;
      expect(f.steps).toContain('panel-security-a');
    });
    it('gives up the second keycard after either way', () => {
      expect(way({ from: start, without: ['term-laser'], until: (v) => v.items.includes('card2') && v.flags.includes('linked') })).not.toBeNull();
    });
  });

  describe('Reactor', () => {
    it('pumps can be primed at the terminal, without the valves', () => {
      expect(way({ without: ['valve1', 'valve2', 'valve3'], until: flag('primed') })!.steps).toContain('term-pump');
    });
    it('pumps can be primed with the valves, without the terminal', () => {
      const steps = way({ without: ['term-pump'], until: flag('primed') })!.steps;
      expect(steps).toEqual(expect.arrayContaining(['valve1', 'valve2', 'valve3']));
    });
    it('pumps can be primed with the valves while the Pump Hall stays dark', () => {
      expect(way({ without: ['term-pump'], onlyIf: (_, v) => !v.zones.includes('pump'), until: flag('primed') })).not.toBeNull();
    });
  });

  describe('the escape', () => {
    const start: SolveOptions['from'] = { room: 'reactor', spawn: 'from-storage', items: ['card1', 'card2'], flags: ['crane', 'laser', 'linked', 'hatch', 'primed', 'restarted'], logs: ['log03'] };
    const atLift = (v: View) => v.uses.includes('lift-call');
    it('works by Storage and the Laboratory', () => {
      expect(way({ from: start, without: ['storage-security', 'duct-cold'], until: atLift })!.steps).toEqual(['start', 'reactor-storage', 'storage-lab', 'lab-test-door', 'lab-lift']);
    });
    it('works by Security and the hatch', () => {
      const steps = way({ from: start, without: ['storage-lab'], until: atLift })!.steps;
      expect(steps).toEqual(expect.arrayContaining(['storage-security', 'hatch-security', 'lab-lift']));
    });
    it('needs the code for the long way, but never for the short one', () => {
      const noCode = { ...start, logs: [] };
      expect(way({ from: noCode, without: ['storage-lab'], until: atLift })).toBeNull();
      expect(way({ from: noCode, until: atLift })).not.toBeNull();
    });
  });

  it('opens the night office from outside only with the Loading Bay and the Cold Store off', () => {
    const seen: View[] = [];
    solve(rooms, { onlyIf: (id, v) => { if (id === 'night-mag' && !v.uses.includes('fuse')) seen.push(v); return true; } });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((v) => v.zones.includes('bay') || v.zones.includes('cold'))).toEqual([]);
    expect(way({ without: ['night-mag'], until: has('fuse') })).toBeNull();
  });

  it('can be finished with nothing optional: no ducts, hatch, wedge, fuse, laser terminal or pump terminal', () => {
    const optional = ['duct-ward', 'duct-office', 'duct-cold', 'duct-check', 'hatch-security', 'hatch-lab', 'wedge', 'fuse', 'term-laser', 'term-pump'];
    expect(way({ without: optional, until: (v) => v.flags.includes('restarted') && v.uses.includes('lift-call') })).not.toBeNull();
  });
  it('cannot be finished without the grid console', () => {
    expect(way({ without: ['term-grid'], until: flag('restarted') })).toBeNull();
  });
  it('lets the player read all ten logs', () => {
    for (let n = 1; n <= 10; n++) {
      const id = `log${String(n).padStart(2, '0')}`;
      expect(way({ until: (v) => v.uses.includes(id) && !v.flags.includes('restarted') }), id).not.toBeNull();
    }
  });
});
