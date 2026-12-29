import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { escape, lab, lobbyEarly, reactor, security, storage } from '../dev/script';
import { ROOMS } from '../src/content/rooms';
import { solve } from '../src/content/solver';
import { PLAYER } from '../src/core/config';
import { clearSave, clone, loadSave, newState, parseSave, storeSave, type SaveFile } from '../src/core/state';
import type { GameState } from '../src/core/types';
import { NO_INPUT, World } from '../src/core/world';
import { Headless } from './driver';

/** Every save the game writes on the long way through, in order. */
const real: SaveFile[] = [];
beforeAll(async () => {
  const d = new Headless(false), b = d.bot;
  Object.assign(d.game, { opts: { relaxed: false, onSave: (f: SaveFile) => real.push(structuredClone(f)) } });
  const c = { office: 'duct', security: 'code', lasers: 'lit', pumps: 'valves', secret: true, logs: true } as const;
  await b.wait(0.2);
  await lab(b, c); await storage(b, c); await security(b, c); await lobbyEarly(b); await reactor(b, c); await escape(b, c);
}, 60000);

const load = (f: unknown): SaveFile | null => parseSave(JSON.stringify(f));
const file = (change: Partial<Record<keyof GameState, unknown>> = {}, at = 0): SaveFile | null => load({ checkpoint: { ...clone(real[at].checkpoint), ...change }, escapeStart: null });
/** Load it, look at everything the screens look at, and walk about. */
const playable = (f: SaveFile): void => {
  const w = new World(ROOMS, f, { relaxed: false });
  const look = (): void => { w.hud(); for (const o of w.room.objects) { w.objState(o.id); if (o.kind === 'panel') w.panel(o.id); if (o.kind === 'terminal') w.terminal(o.id); } };
  look();
  for (let i = 0; i < 90 && !w.over; i++) w.step({ ...NO_INPUT, mx: i % 30 < 15 ? 1 : -1, my: i % 20 < 10 ? 1 : -1, use: i % 25 === 0 }, 1 / 60);
  look();
  if (w.over !== 'room') expect(w.grid.boxHits(w.player.x, w.player.y, PLAYER.halfW, PLAYER.halfH), JSON.stringify(f.checkpoint)).toBe(false);
  w.drain(); w.restart(); look();
};
/** The game can be finished from here. */
const finishes = (s: GameState): boolean => solve(ROOMS, {
  from: { room: s.room, spawn: Object.keys(ROOMS[s.room].spawns)[0], zones: Object.entries(s.zones).flatMap(([z, on]) => (on ? [z as keyof typeof s.zones] : [])), items: s.items, flags: s.flags, logs: s.logs },
  until: (v) => v.room === 'lift' && v.flags.includes('restarted'),
}).found !== null;

describe('saves the game wrote', () => {
  it('come back exactly as they were, from every room', () => {
    expect(new Set(real.map((f) => f.checkpoint.room)).size).toBe(5);
    expect(real.some((f) => f.escapeStart)).toBe(true);
    for (const f of real) expect(load(f)).toEqual(f);
  });
  it('are playable', () => { for (const f of real) playable(load(f)!); });
  it('hold with a door wedged open', () => {
    const s = clone(real.find((f) => f.checkpoint.items.includes('wedge'))!.checkpoint);
    s.items = s.items.filter((i) => i !== 'wedge'); s.wedgedDoor = 'storage-cold';
    expect(load({ checkpoint: s, escapeStart: null })!.checkpoint).toEqual(s);
  });
});

describe('damaged saves', () => {
  it('missing, empty, foreign and cut short: no save', () => {
    const text = JSON.stringify(real[5]);
    for (const raw of [null, '', 'null', '[]', '7', '"x"', '{}', '{"checkpoint":null}', 'undefined', '<html>']) expect(parseSave(raw)).toBeNull();
    for (let n = 0; n < text.length; n += 13) expect(parseSave(text.slice(0, n))).toBeNull();
  });
  it('another version, or a value of the wrong type: no save', () => {
    expect(file({ version: 2 })).toBeNull();
    expect(file({ version: '1' })).toBeNull();
    for (const key of Object.keys(newState()) as (keyof GameState)[]) {
      for (const bad of ['x', 5, true, [1], undefined]) {
        if (key === 'bolts' && bad === 5) continue;
        if (key === 'wedgedDoor' && bad === 'x') continue;
        expect(file({ [key]: bad }), `${key} = ${String(bad)}`).toBeNull();
      }
    }
    expect(file({ room: 'attic' })).toBeNull();
    expect(file({ at: { x: null, y: 3, dir: 's' } })).toBeNull();
  });
  it('names the game does not know are dropped, and nothing counts twice', () => {
    const s = file({ logs: ['log01', 'log01', 'log99'], items: ['card1', 'card1', 'sword'], flags: ['crane', 'dance'], taken: ['card1', 'nothing'], visited: ['lab', 'attic'], openDoors: ['lab-ward-door', 'lab-storage', 'x'], wedgedDoor: 'lab-storage' })!.checkpoint;
    expect(s).toMatchObject({ logs: ['log01'], items: ['card1'], flags: ['crane'], taken: ['card1'], visited: ['lab'], openDoors: ['lab-ward-door'], wedgedDoor: null });
  });
  it('numbers out of range are brought back into it', () => {
    const s = file({ bolts: 1e9, stats: { time: -5, spotted: -1, caught: 2.5 } })!.checkpoint;
    expect(s.bolts).toBe(PLAYER.maxBolts);
    expect(s.stats).toEqual({ time: 0, spotted: 0, caught: 2 });
    expect(file({ bolts: -4 })!.checkpoint.bolts).toBe(0);
  });
  it('a place inside a wall or off the map becomes the entrance of the room', () => {
    for (const at of [{ x: -900, y: 40, dir: 's' }, { x: 1e12, y: 1e12, dir: 'n' }, { x: 2, y: 2, dir: 'e' }]) {
      const f = file({ at })!, p = Object.values(ROOMS.lab.spawns)[0];
      expect(f.checkpoint.at).toMatchObject({ x: (p.x + 0.5) * 16, y: (p.y + 0.5) * 16 });
      playable(f);
    }
  });
});

describe('saves that would strand the player', () => {
  it('a taken item that is nowhere is given back', () => {
    expect(file({ taken: ['card1'], items: [] })!.checkpoint.items).toEqual(['card1']);
  });
  it('a room the player could not have reached becomes the Laboratory', () => {
    for (const room of ['storage', 'security', 'reactor', 'lift']) expect(file({ room, items: [], taken: [], flags: [] })!.checkpoint.room).toBe('lab');
  });
  it('a solved board, or three turned valves, count as done', () => {
    const solved = real.find((f) => f.checkpoint.boards.grid && f.checkpoint.flags.includes('linked'))!.checkpoint;
    expect(load({ checkpoint: { ...solved, flags: [] }, escapeStart: null })!.checkpoint.flags).toContain('linked');
    expect(file({ flags: ['valve1', 'valve2', 'valve3'] })!.checkpoint.flags).toContain('primed');
  });
  it('a running reactor always has an escape with time on the clock', () => {
    const late = real.findIndex((f) => f.checkpoint.escape);
    for (const escape of [null, { remaining: 0, usedPanels: [] }, { remaining: -3, usedPanels: ['x'] }]) {
      const f = file({ escape }, late)!;
      expect(f.checkpoint.escape!.remaining).toBeGreaterThanOrEqual(60);
      const w = new World(ROOMS, f, { relaxed: false });
      w.step(NO_INPUT, 0.1);
      expect(w.over).toBeNull();
    }
    expect(file({ escape: { remaining: 1e9, usedPanels: [] } }, late)!.checkpoint.escape!.remaining).toBeLessThan(200);
  });
  it('more power than there are feeds is cut back', () => {
    const all = Object.fromEntries(Object.keys(newState().zones).map((z) => [z, true]));
    const on = (s: GameState): string[] => Object.entries(s.zones).flatMap(([z, v]) => (v ? [z] : []));
    expect(on(file({ zones: all })!.checkpoint)).toEqual(['ward', 'bay', 'check']);
    expect(on(file({ zones: all, flags: ['linked'] })!.checkpoint)).toHaveLength(3);
  });

  it('whatever is wrong with it, a save is refused or can be played and finished', () => {
    let seed = 7;
    const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];
    const junk = (): unknown => pick<unknown>([0, 1, -1, 0.5, 1e9, true, false, null, '', 'lab', 'reactor', 'card1', 'linked', 'panel-lab', [], {}, ['card2'], [3, 1, 2]]);
    const damage = (o: Record<string, unknown> | unknown[]): void => {
      if (typeof o !== 'object' || o === null) return;
      const keys = Object.keys(o);
      if (!keys.length) return;
      const k = pick(keys) as never, v = o[k] as unknown;
      if (typeof v === 'object' && v !== null && rnd() < 0.75) { damage(v as Record<string, unknown>); return; }
      if (Array.isArray(o)) { if (rnd() < 0.5) o.splice(Number(k), 1); else o.push(o[k]); return; }
      (o as Record<string, unknown>)[k] = typeof v === 'boolean' ? !v : typeof v === 'number' && rnd() < 0.8 ? v + (rnd() - 0.5) * 900 : junk();
    };
    let kept = 0;
    const checked = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const f = structuredClone(pick(real));
      for (let n = 1 + Math.floor(rnd() * 5); n > 0; n--) damage(rnd() < 0.8 ? f.checkpoint as never : f as never);
      const got = load(f);
      if (!got) continue;
      kept++;
      playable(got);
      expect(load(got)).toEqual(got); // mending twice changes nothing more
      const s = got.checkpoint, key = JSON.stringify([s.room, s.zones, s.items, s.flags, s.logs.includes('log03')]);
      if (checked.size < 25 && !checked.has(key)) { checked.add(key); expect(finishes(s), key).toBe(true); }
    }
    expect(kept).toBeGreaterThan(100);
  }, 120000);
});

describe('storage', () => {
  afterEach(() => { clearSave(); vi.unstubAllGlobals(); });
  const disk = (over: Partial<Storage> = {}): Map<string, string> => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, ...over });
    return m;
  };
  const no = (): never => { throw new DOMException('no', 'QuotaExceededError'); };

  it('keeps and clears a save', () => {
    disk();
    expect(loadSave()).toBeNull();
    expect(storeSave(real[3])).toBe(true);
    expect(loadSave()).toEqual(real[3]);
    clearSave();
    expect(loadSave()).toBeNull();
  });
  it('blocked: nothing throws, and Continue works until the page closes', () => {
    disk({ getItem: no, setItem: no, removeItem: no });
    expect(loadSave()).toBeNull();
    expect(storeSave(real[4])).toBe(false);
    expect(loadSave()).toEqual(real[4]);
    clearSave();
    expect(loadSave()).toBeNull();
  });
  it('full: the newest save wins over the older one on disk, and room later is used', () => {
    let full = false;
    const m = new Map<string, string>();
    disk({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (full) no(); m.set(k, v); } });
    storeSave(real[1]); full = true;
    expect(storeSave(real[6])).toBe(false);
    expect(loadSave()).toEqual(real[6]);
    full = false;
    expect(storeSave(real[7])).toBe(true);
    expect(loadSave()).toEqual(real[7]);
    expect(m.size).toBe(1);
  });
});
