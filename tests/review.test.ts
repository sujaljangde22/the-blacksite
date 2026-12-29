import { describe, expect, it } from 'vitest';
import { makeWorld, put, run, use } from './fixture';
import { newState } from '../src/core/state';
import { World } from '../src/core/world';
import { ESCAPE } from '../src/core/config';
import { ROOMS } from '../src/content/rooms';
import type { DroneDef, GameState } from '../src/core/types';

const orderly = (over: Partial<DroneDef> = {}): DroneDef => ({ id: 'o', type: 'orderly', zone: 'ward', route: [[12, 6], [12, 9]], ...over });
const both = { ...newState().zones, ward: true, test: true };
const door = { kind: 'door' as const, id: 'door', x: 15, y: 5, w: 2, h: 2, axis: 'v' as const, zone: 'test' as const };
const escape = (remaining = 60): Partial<GameState> => ({ zones: both, flags: ['restarted'], escape: { remaining, usedPanels: [] } });

describe('drones and doors', () => {
  it('a hunting drone opens a powered door instead of freezing in front of it', () => {
    const stuck: string[] = [];
    for (let y = 3; y <= 9; y++) for (let x = 8; x <= 14; x += 0.5) {
      const w = makeWorld({ drones: [orderly({ route: [[11, 6]] })] }, { zones: both });
      put(w, 29, 10); w.player.hiddenIn = 'x';
      const d = w.drones[0], aim = { x: 21 * 16, y: 6 * 16 };
      Object.assign(d, { x: (x + 0.5) * 16, y: (y + 0.5) * 16, mood: 'suspicious', target: aim, path: [], repath: 0, wait: 0 });
      let through = false;
      for (let t = 0; t < 20 && !through; t++) { run(w, 0.5); through = d.x > 17 * 16; }
      if (!through) stuck.push(`${x},${y}`);
    }
    expect(stuck).toEqual([]);
  });
  it('a drone shut out of its zone waits, then walks home once the way opens', () => {
    const w = makeWorld({ objects: [{ ...door, zone: null }], drones: [orderly({ route: [[5, 9], [8, 9]] })] }, { zones: both });
    const d = w.drones[0];
    Object.assign(d, { x: 24.5 * 16, y: 9.5 * 16, mood: 'return' });
    put(w, 29, 10); w.player.hiddenIn = 'x';
    const shut = run(w, 10).filter((e) => e.type === 'mood');
    expect(shut.length).toBeLessThan(3);
    expect(d.x).toBeGreaterThan(17 * 16);
    const def = w.room.objects[0];
    w.grid.block(def as typeof door, false);
    Object.assign(w, { doors: new Map([['door', { def, open: 1, want: true, timer: 0, blocked: false }]]) });
    run(w, 15);
    expect(d.x).toBeLessThan(15 * 16);
  });
  it('an orderly out of reserve in the dark gives up once, not every tick', () => {
    const w = makeWorld({ drones: [orderly({ route: [[4, 6]] })] }, { zones: { ...both, test: false } });
    const d = w.drones[0];
    Object.assign(d, { x: 20 * 16, y: 6 * 16, mood: 'chase', reserve: 0.3, facing: 0 });
    put(w, 27, 6);
    expect(run(w, 3).filter((e) => e.type === 'mood').length).toBeLessThan(5);
  });
});

describe('the escape', () => {
  it('a blackout carries on through a door, then the power comes back', () => {
    const w = makeWorld({}, escape());
    w.toggleZone('panel', 'test');
    run(w, 2);
    w.enter('storage', 'start');
    expect(w.state.zones.test).toBe(false);
    run(w, 7);
    expect(w.state.zones.test).toBe(false);
    run(w, 2);
    expect(w.state.zones.test).toBe(true);
  });
  it('restarting clears a blackout', () => {
    const w = makeWorld({}, escape());
    w.toggleZone('panel', 'test');
    w.restart();
    expect(w.state.zones.test).toBe(true);
  });
  it('opening a panel does not save, so it cannot buy time back', () => {
    const saves = (state: Partial<GameState>) => { const w = makeWorld({ spawns: { start: { x: 1, y: 4, dir: 'n' } } }, state); run(w, 0.1); return use(w).filter((e) => e.type === 'checkpoint' || e.type === 'open').map((e) => e.type); };
    expect(saves({ zones: both })).toEqual(['checkpoint', 'open']);
    expect(saves(escape(8))).toEqual(['open']);
  });
  it('trying again after time runs out follows the senses setting of the moment', () => {
    const opts = { relaxed: false }, first = makeWorld({}, escape(125));
    const start = structuredClone(first.state);
    const w = new World({ ...ROOMS, lab: first.room }, { checkpoint: { ...start, escape: { remaining: 0.05, usedPanels: [] } }, escapeStart: start }, opts);
    run(w, 0.5);
    expect(w.over).toBe('timeUp');
    opts.relaxed = true;
    w.restart();
    expect(w.state.escape!.remaining).toBe(ESCAPE.time + ESCAPE.relaxedExtra);
  });
  it('leaving the lobby does not make the lift start again', () => {
    const w = makeWorld({}, { ...escape(), flags: ['restarted', 'liftCalled'] });
    w.liftWait = 2;
    w.enter('storage', 'start');
    expect(w.liftWait).toBe(2);
  });
});

describe('interruptions', () => {
  it('an aim that is cancelled does not throw the bolt', () => {
    const w = makeWorld({}, { zones: both, bolts: 3 });
    run(w, 0.5, { throwing: true });
    expect(w.player.aim).not.toBeNull();
    w.cancelAim();
    run(w, 0.5);
    expect(w.state.bolts).toBe(3);
  });
  it('a press left over from the last room is forgotten', () => {
    const w = makeWorld({ spawns: { start: { x: 1, y: 4, dir: 'n' } } }, { zones: both });
    w.step({ mx: 0, my: 0, run: false, sneak: false, use: true, throwing: false }, 0.0001);
    w.enter('storage', 'start'); w.drain();
    expect(run(w, 1).some((e) => e.type === 'open')).toBe(false);
  });
  it('time and catches are saved when the player is put back', () => {
    const w = makeWorld({}, { zones: both });
    w.checkpoint();
    w.state.stats.caught = 3;
    w.restart();
    expect((w as unknown as { save: { checkpoint: GameState } }).save.checkpoint.stats.caught).toBe(3);
  });
});

describe('what the panel and the prompts tell the player', () => {
  const at = (room: 'lab' | 'storage' | 'security', state: Partial<GameState> = {}): World => {
    const start: GameState = { ...newState(), room, ...state, at: { x: 0, y: 0, dir: 's' } };
    return new World(ROOMS, { checkpoint: start, escapeStart: null });
  };
  it('the panel names the door out of the room that a zone runs, and the lasers it raises', () => {
    expect(at('lab').panel('panel-lab').zones.find((z) => z.id === 'ward')!.runs).toContain('Storage door');
    const check = (w: World): string => w.panel(ROOMS.security.objects.find((o) => o.kind === 'panel')!.id).zones.find((z) => z.id === 'check')!.wakes;
    expect(check(at('security'))).toContain('lasers');
    expect(check(at('security', { flags: ['laser'] }))).not.toContain('lasers');
  });
  it('a dead door says which zone it needs', () => {
    const w = makeWorld({ objects: [door] }, { zones: { ...both, test: false } });
    put(w, 14, 5); w.player.dir = 'e';
    expect(use(w).find((e) => e.type === 'denied')).toMatchObject({ text: 'No power: Test Wing' });
  });
});

describe('progress keeps itself', () => {
  const crane = { kind: 'switch' as const, id: 'crane', x: 15, y: 6, action: 'crane' as const, zone: 'ward' as const };
  it('a switch that opens the way is still thrown after a restart', () => {
    const w = makeWorld({ objects: [crane] }, { zones: both });
    put(w, 14, 6); w.player.dir = 'e'; w.drain();
    use(w); run(w, 3);
    expect(w.state.flags).toContain('crane');
    w.restart();
    expect(w.state.flags).toContain('crane');
  });
  it('the panel names only doors that leave the room', () => {
    const inner = ROOMS.security.objects.find((o) => o.id === 'cage-door')!;
    expect(inner).toMatchObject({ zone: 'check' });
    const start: GameState = { ...newState(), room: 'security', at: { x: 0, y: 0, dir: 's' } };
    const w = new World(ROOMS, { checkpoint: start, escapeStart: null });
    expect(w.panel(ROOMS.security.objects.find((o) => o.kind === 'panel')!.id).zones.find((z) => z.id === 'check')!.runs).toBe('');
  });
});

describe('dead machines explain themselves', () => {
  it('the crane and the lift lobby door say what they wait for', () => {
    const crane = { kind: 'switch' as const, id: 'crane', x: 15, y: 6, action: 'crane' as const, zone: 'test' as const };
    const w = makeWorld({ objects: [crane] }, { zones: { ...both, test: false } });
    put(w, 14, 6); w.player.dir = 'e'; w.drain();
    expect(use(w).find((e) => e.type === 'denied')).toMatchObject({ text: 'The crane has no power: Test Wing' });
    const l = makeWorld({ objects: [{ ...door, zone: 'lobby' as const }] }, { zones: both });
    put(l, 14, 5); l.player.dir = 'e'; l.drain();
    expect(use(l).find((e) => e.type === 'denied')).toMatchObject({ text: 'No power until the reactor runs' });
  });
});
