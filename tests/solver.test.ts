import { describe, expect, it } from 'vitest';
import { doorSides } from '../src/content/check';
import { solve, usableThroughWalls, type Rooms, type SampleState, type SolveOptions, type View } from '../src/content/solver';
import { CODES } from '../src/content/logs';
import { ZONE_IDS } from '../src/content/zones';
import { newState } from '../src/core/state';
import { TILE, type Dir, type GameEvent, type GameState, type RoomDef, type RoomId, type ZoneId } from '../src/core/types';
import { NO_INPUT, World } from '../src/core/world';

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
  it('keeps the keycard out of reach when both ways are shut', () => {
    expect(way({ without: ['lab-office', 'duct-ward', 'duct-office'], until: has('card1') })).toBeUndefined();
    expect(way({ without: ['lab-ward-door', 'duct-ward', 'duct-office'], until: has('card1') })).toBeUndefined();
  });
  it('opens Storage only with the keycard and the ward lit', () => {
    expect(way({ until: inRoom('storage') })!.at(-1)).toBe('lab-storage');
    expect(way({ until: inRoom('storage') })).toContain('panel-lab');
    expect(way({ without: ['card1'], until: inRoom('storage') })).toBeUndefined();
    expect(way({ without: ['panel-lab'], until: inRoom('storage') })).toBeUndefined();
  });
  it('is caught out by a broken room', () => {
    const broken = solve(without(lab, 'lab', 'panel-lab'));
    expect(broken.noPanel.length).toBeGreaterThan(0);
    expect(broken.noEnding.length).toBeGreaterThan(0);
  });
});

describe.skipIf(Object.keys(rooms).length < 5)('the whole facility', () => {
  /** Every pass through the night office wall, noted during the full search. */
  const nightWall = { fromOutside: 0, powered: 0 };
  const full = solve(rooms, {
    sample: 700,
    onlyIf: (id, view) => {
      if (id !== 'night-mag') return true;
      const v = view();
      if (!v.uses.includes('fuse')) { nightWall.fromOutside++; if (v.zones.includes('bay') || v.zones.includes('cold')) nightWall.powered++; }
      return true;
    },
  });
  const way = (o: SolveOptions) => solve(rooms, o).found;

  it('looks at every power setting, the hatch open, and the wedge left in every door it fits', () => {
    const upTo = (n: number) => { let c = 1, t = 1; for (let k = 1; k <= n; k++) { c = (c * (10 - k)) / k; t += c; } return t; };
    expect(full.covered.zoneSettings).toBe(upTo(4) + 1); // up to four of nine zones, and all nine in the escape
    expect(full.covered.afterHatch).toBeGreaterThan(10_000);
    expect(full.covered.wedgedIn).toEqual(['cage-door', 'lab-office', 'storage-cold']);
  });
  it('always has a way to a working panel', () => expect(full.noPanel).toEqual([]));
  it('can always still be finished', () => expect(full.noEnding).toEqual([]));
  it('has nothing that can be used through a wall', () => expect(usableThroughWalls(rooms)).toEqual([]));
  it('lets a blackout in the escape strand the player only behind the lasers, beside a panel that can cut them again', () => {
    const elsewhere = full.blackoutTraps.filter((v) => v.room !== 'security' || v.flags.includes('laser') || !(v.uses.includes('panel-security-b') || v.uses.includes('control-door')));
    expect(elsewhere).toEqual([]);
  });

  it('notices dead ends when a room is broken', () => {
    expect(solve(without(rooms, 'storage', 'crane')).noEnding.length).toBeGreaterThan(0);
    // Dash out of the Laboratory as the lobby goes dark, and without the lobby panel there is no way back.
    const late: SolveOptions['from'] = { room: 'lab', spawn: 'from-hatch', items: ['card1', 'card2'], flags: ['crane', 'laser', 'linked', 'hatch', 'primed'], logs: ['log03'] };
    const trapped = solve(without(rooms, 'lift', 'panel-lift'), { from: late });
    expect(trapped.noPanel.length).toBeGreaterThan(0);
    expect(trapped.noPanel.every((v) => v.room === 'lift' && !v.zones.includes('lobby'))).toBe(true);
  });

  describe('Storage to Security', () => {
    it('works with the code and no duct', () => {
      const f = way({ without: ['duct-cold', 'duct-check'], until: inRoom('security') })!;
      expect(f.steps.at(-1)).toBe('storage-security');
      expect(f.steps).toContain('log03');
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
      const f = way({ from: start, onlyIf: (id, v) => id !== 'laser' || v().zones.includes('check'), until: flag('linked') })!;
      expect(f.steps).toEqual(expect.arrayContaining(['term-laser', 'laser', 'panel-security-b', 'term-grid']));
    });
    it('can be crossed dark, without the terminal', () => {
      const f = way({ from: start, without: ['term-laser'], until: flag('linked') })!;
      // The console itself needs power, so the last panel is part of the way.
      expect(f.steps).toEqual(['start', 'panel-security-a', 'laser', 'control-door', 'panel-security-b', 'term-grid']);
    });
    it('gives up the second keycard after the dark way too', () => {
      expect(way({ from: start, without: ['term-laser'], until: (v) => v.items.includes('card2') && v.flags.includes('linked') })).not.toBeNull();
    });
  });

  describe('Reactor', () => {
    const start: SolveOptions['from'] = { room: 'reactor', spawn: 'from-storage', zones: ['bay'], items: ['card1', 'card2'], flags: ['crane', 'linked'] };
    it('pumps can be primed at the terminal, without the valves', () => {
      expect(way({ from: start, without: ['valve1', 'valve2', 'valve3'], until: flag('primed') })!.steps).toContain('term-pump');
    });
    it('pumps can be primed with the valves while the Pump Hall stays dark', () => {
      const steps = way({ from: start, without: ['term-pump'], onlyIf: (_, v) => !v().zones.includes('pump'), until: flag('primed') })!.steps;
      expect(steps).toEqual(expect.arrayContaining(['valve1', 'valve2', 'valve3']));
    });
  });

  describe('the escape', () => {
    const start: SolveOptions['from'] = { room: 'reactor', spawn: 'from-storage', items: ['card1', 'card2'], flags: ['crane', 'laser', 'linked', 'hatch', 'primed', 'restarted'], logs: ['log03'] };
    const atLift = (v: View) => v.uses.includes('lift-call');
    it('works by Storage and the Laboratory', () => {
      expect(way({ from: start, without: ['storage-security', 'duct-cold'], until: atLift })!.steps).toEqual(['start', 'reactor-storage', 'storage-lab', 'lab-test-door', 'lab-lift']);
    });
    it('works by Security and the hatch', () => {
      expect(way({ from: start, without: ['storage-lab'], until: atLift })!.steps).toEqual(expect.arrayContaining(['reactor-storage', 'storage-security', 'hatch-security', 'lab-lift']));
    });
    it('needs the code for the long way, but never for the short one', () => {
      const noCode = { ...start, logs: [] };
      expect(way({ from: noCode, without: ['storage-lab', 'log03'], until: atLift })).toBeNull();
      expect(way({ from: noCode, without: ['log03'], until: atLift })).not.toBeNull();
    });
  });

  it('opens the night office from outside only with the Loading Bay and the Cold Store off', () => {
    expect(nightWall.fromOutside).toBeGreaterThan(0);
    expect(nightWall.powered).toBe(0);
    const bare: SolveOptions['from'] = { room: 'storage', spawn: 'from-lab', items: ['card1', 'card2'], flags: ['crane', 'laser', 'linked', 'hatch', 'primed'], logs: ['log03'] };
    expect(way({ from: bare, until: has('fuse') })!.steps).toContain('night-mag');
    expect(way({ from: bare, without: ['night-mag'], until: has('fuse') })).toBeNull();
  });
  it('can be finished with nothing optional: no ducts, hatch, wedge, fuse, laser terminal or pump terminal', () => {
    const optional = ['duct-ward', 'duct-office', 'duct-cold', 'duct-check', 'hatch-security', 'hatch-lab', 'wedge', 'fuse', 'term-laser', 'term-pump'];
    expect(way({ without: optional, until: (v) => v.flags.includes('restarted') && v.uses.includes('lift-call') })).not.toBeNull();
  });
  it('cannot be finished without the grid console', () => {
    expect(way({ without: ['term-grid'], until: flag('restarted') })).toBeNull();
  });
  it('lets the player read all ten logs before the escape', () => {
    const seen = new Set<string>();
    // `until` sees every place the search reaches, so one pass can note them all.
    solve(rooms, { until: (v) => { if (!v.flags.includes('restarted')) for (const id of v.uses) if (id.startsWith('log')) seen.add(id); return seen.size === 10; } });
    expect([...seen].sort()).toEqual(['log01', 'log02', 'log03', 'log04', 'log05', 'log06', 'log07', 'log08', 'log09', 'log10']);
  });

  describe('the solver and the real game agree', () => {
    // Drones are left out: they can delay the player but never open or lock anything for good.
    const quiet = Object.fromEntries(Object.entries(rooms).map(([id, r]) => [id, { ...r, drones: [], cameras: [] }])) as unknown as Record<RoomId, RoomDef>;
    const open = (v: View, [x, y]: [number, number], dir: Dir = 's'): World => {
      const owned = Object.values(quiet).flatMap((r) => r.objects).filter((o) => o.kind === 'pickup' && (v.items.includes(o.item as never) || (o.item === 'wedge' && v.wedged)));
      const state: GameState = {
        ...newState(), room: v.room, at: { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, dir }, zones: Object.fromEntries(ZONE_IDS.map((z) => [z, v.zones.includes(z)])) as Record<ZoneId, boolean>,
        items: [...v.items], flags: [...v.flags], logs: [...v.logs], wedgedDoor: v.wedged, taken: owned.map((o) => o.id), escape: v.flags.includes('restarted') ? { remaining: 120, usedPanels: [] } : null,
      };
      return new World(quiet, { checkpoint: state, escapeStart: null });
    };
    const run = (w: World, seconds: number, use = false): GameEvent[] => {
      const out: GameEvent[] = [];
      for (let t = 0; t < seconds && !w.over; t += 1 / 60) { w.step({ ...NO_INPUT, use: use && t === 0 }, 1 / 60); out.push(...w.drain()); }
      return out;
    };
    /** Stand there, turn until the game offers this object, and press the key. */
    const press = (v: View, at: [number, number], id: string): { w: World; events: GameEvent[] } | null => {
      for (const dir of ['n', 's', 'e', 'w'] as const) {
        const w = open(v, at, dir);
        run(w, 0.02);
        if (w.focus?.obj.id === id) return { w, events: run(w, 1.1, true) };
      }
      return null;
    };
    const tried = new Set<string>();
    const wrong: string[] = [];
    let offered = 0, silent = 0;
    /** Which answers each gate was tried with, so none is only ever seen open or only ever seen shut. */
    const seen = new Map<string, Set<number>>();
    const note = (v: View, what: string) => wrong.push(`${v.room} ${what} (on: ${v.zones.join(' ')}; has: ${[...v.items, ...v.flags, ...v.logs].join(' ')}; wedge: ${v.wedged})`);
    const once = (key: string) => tried.size < tried.add(key).size;

    const gate = (v: View, g: SampleState['gates'][number]) => {
      const room = quiet[v.room], o = room.objects.find((x) => x.id === g.id)!, sure = g.open === 1;
      if (o.kind === 'laser' || o.kind === 'container') {
        const w = open(v, g.stand!);
        run(w, 0.1);
        if (w.grid.solid(o.x, o.y) === sure) note(v, `${o.id}: solver says ${g.open}`);
      } else if (o.kind === 'maglock') {
        const side = doorSides(o).find((s) => Math.hypot(s.x - g.stand![0], s.y - g.stand![1]) < 2)!, w = open(v, [side.x, side.y]);
        run(w, 1.2);
        if (w.grid.solid(o.x, o.y) === sure) note(v, `${o.id}: solver says ${g.open}`);
      } else {
        // A wedged door already stands open, and the key would take the wedge out.
        if (o.kind === 'door' && v.wedged === o.id) { const w = open(v, g.stand!); if (w.objState(o.id).open < 0.6 || !sure) note(v, `${o.id}: wedged but shut`); return; }
        const p = press(v, g.stand!, o.id);
        if (!p) { silent++; return; }
        offered++;
        const moved = p.events.find((e) => e.type === 'room');
        if (o.kind === 'door') {
          if (g.open === 2 && !(p.events.some((e) => e.type === 'open' && e.overlay === 'keypad') && p.w.tryCode(o.id, CODES[o.code!]))) note(v, `${o.id}: no keypad`);
          if (sure !== p.w.objState(o.id).open > 0.6 && g.open !== 2) note(v, `${o.id}: solver says ${g.open}`);
          if (sure && o.crossRoom) {
            const e = room.objects.find((x) => x.kind === 'exit' && doorSides(o).some((s) => s.x < x.x + x.w && x.x < s.x + s.w && s.y < x.y + x.h && x.y < s.y + s.h))!;
            Object.assign(p.w.player, { x: (e.x + 0.5) * TILE, y: (e.y + 0.5) * TILE });
            const left = run(p.w, 0.1).find((x) => x.type === 'room');
            if (left?.type !== 'room' || left.to !== g.toRoom) note(v, `${o.id}: does not lead to ${g.toRoom}`);
          }
        } else {
          const went = moved?.type === 'room' ? moved.to : p.events.some((e) => e.type === 'duct') ? v.room : null;
          if (went !== (sure ? g.toRoom : null)) note(v, `${o.id}: solver says ${g.open} to ${g.toRoom}, the game went to ${went}`);
        }
      }
    };

    it('on every kind of gate, switch, terminal, pickup, wedge and panel', () => {
      const doing = new Set<string>();
      for (const s of full.sample) {
        const v = s.view;
        if (v.frozen) continue; // loading a save shuts these, so they cannot be set up this way
        const room = quiet[v.room], zoneOf = (id: string) => room.objects.find((o) => o.id === id);
        for (const g of s.gates) {
          const o = zoneOf(g.id)!, depends = ['zone' in o && o.zone && v.zones.includes(o.zone), 'fanZone' in o && o.fanZone && v.zones.includes(o.fanZone), 'zones' in o && o.zones.map((z) => v.zones.includes(z)), v.items.filter((i) => i !== 'fuse'), v.logs, v.flags.includes('laser'), v.flags.includes('crane'), v.flags.includes('hatch'), v.wedged];
          if (g.stand && once(`${v.room} ${g.id} ${g.stand} ${JSON.stringify(depends)}`)) { gate(v, g); doing.add(o.kind); seen.set(g.id, (seen.get(g.id) ?? new Set()).add(g.open)); }
        }
        const now = JSON.stringify([v.items, v.flags, v.logs, v.wedged]);
        for (const a of s.acts) {
          if (!once(`${a.id} ${now} ${v.zones.filter((z) => ['bay', 'cold', 'test', 'check', 'control', 'pump', 'core'].includes(z))}`)) continue;
          if (a.id.startsWith('wedge')) {
            const id = a.id.split(' ').pop()!, p = press(v, a.stand, id);
            if (!p) { silent++; continue; }
            if (a.id.startsWith('wedge in')) run(p.w, 0.5, true);
            if (p.w.state.wedgedDoor !== a.after.wedged) note(v, a.id);
            if (a.after.frozen) { run(p.w, 4); if (p.w.objState(id).open < 0.6) note(v, `${id} shut without power`); }
            doing.add(a.id.slice(0, 9));
            continue;
          }
          const p = press(v, a.stand, a.id), o = zoneOf(a.id)!;
          if (!p) { silent++; continue; }
          offered++;
          doing.add(o.kind);
          if (o.kind === 'terminal') { if (!p.events.some((e) => e.type === 'open' && e.overlay === 'terminal')) note(v, `${a.id} will not open`); continue; }
          // Once primed, which wheels were turned no longer matters.
          const plain = (f: readonly string[]) => f.filter((x) => !(f.includes('primed') && x.startsWith('valve'))).sort().join();
          const got = p.w.state;
          if (a.after.items.some((i) => !got.items.includes(i)) || a.after.logs.some((l) => !got.logs.includes(l)) || plain(a.after.flags) !== plain(got.flags) || a.after.zones.some((z) => !got.zones[z])) note(v, a.id);
        }
        // What the solver says does nothing must do nothing.
        for (const id of v.uses) {
          const o = zoneOf(id)!;
          if (!(o.kind === 'switch' || o.kind === 'terminal' || o.kind === 'pickup') || s.acts.some((a) => a.id === id) || !once(`no ${id} ${now} ${v.zones}`)) continue;
          const at = s.stand[id], p = press(v, at, id);
          if (p && (JSON.stringify([p.w.state.items, p.w.state.flags]) !== JSON.stringify([v.items, v.flags]) && !(o.kind === 'switch' && v.flags.includes('primed')) && !(o.kind === 'switch' && o.action === 'liftCall') && !(o.kind === 'pickup' && o.item === 'bolts') || p.events.some((e) => e.type === 'open'))) note(v, `${id} works, the solver says it does not`);
        }
        for (const p of s.panels) {
          if (!once(`${p.id} ${v.flags.includes('linked')} ${v.flags.includes('restarted')} ${v.items.includes('fuse')} ${v.zones}`)) continue;
          const w = open(v, p.stand), mode = w.panel(p.id).mode;
          if (p.works !== (mode === 'route')) { note(v, `${p.id} is ${mode}`); continue; }
          doing.add('panel');
          for (const want of p.settings.filter((_, i) => i % 17 === 0 || i === p.settings.length - 1)) {
            for (const z of w.panel(p.id).zones) if (z.on && !want.includes(z.id)) w.toggleZone(p.id, z.id);
            for (const z of want) if (!w.state.zones[z]) w.toggleZone(p.id, z);
            if (ZONE_IDS.filter((z) => w.state.zones[z]).join() !== want.join()) note(v, `${p.id} cannot set ${want.join(' ')}`);
          }
          if (p.works && Math.max(...p.settings.map((z) => z.length)) < ZONE_IDS.filter((z) => w.state.zones[z]).length) note(v, `${p.id} gives more feeds than the solver thinks`);
        }
      }
      expect([...new Set(wrong)]).toEqual([]);
      expect([...doing].sort()).toEqual(expect.arrayContaining(['container', 'door', 'duct', 'hatch', 'laser', 'maglock', 'panel', 'pickup', 'switch', 'terminal']));
      // Every gate that can be shut was tried both ways. The rest have no lock on that side.
      const oneWay = [...seen].filter(([, v]) => !(v.has(0) && v.has(1))).map(([id]) => id).sort();
      expect(oneWay).toEqual(['control-door', 'core-door', 'hatch-security', 'lab-test-door', 'lab-ward-door', 'pump-door']);
      const gates = Object.values(rooms).flatMap((r) => r!.objects).filter((o) => ['door', 'duct', 'hatch', 'laser', 'maglock', 'container'].includes(o.kind)).map((o) => o.id);
      expect([...seen.keys()].sort()).toEqual(gates.sort());
      // Now and then something else is nearer and takes the key press. That must stay rare, or this proves little.
      expect(offered).toBeGreaterThan(300);
      expect(silent).toBeLessThan(offered * 0.1);
    }, 20_000);
  });
});
