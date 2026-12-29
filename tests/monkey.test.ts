import { describe, expect, it } from 'vitest';
import { ROOMS } from '../src/content/rooms';
import { World, type PlayerInput } from '../src/core/world';
import { newState } from '../src/core/state';
import { ZONE_IDS } from '../src/content/zones';
import type { GameState, RoomId } from '../src/core/types';

/** Small repeatable random numbers. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A player who presses anything, anywhere, and never waits. */
const monkey = (room: RoomId, seed: number, escape: boolean, seconds = 60): string[] => {
  const r = dice(seed), wrong: string[] = [];
  const all: Partial<GameState> = { items: ['card1', 'card2', 'wedge', 'fuse'], bolts: 9, flags: escape ? ['linked', 'laser', 'crane', 'primed', 'restarted'] : ['linked'], escape: escape ? { remaining: 60, usedPanels: [] } : null };
  const zones = Object.fromEntries(ZONE_IDS.map((z) => [z, escape || r() < 0.5])) as GameState['zones'];
  const w = new World(ROOMS, { fresh: { ...newState(), ...all, zones, room } }, { relaxed: r() < 0.5 });
  w.enter(room, Object.keys(ROOMS[room].spawns)[0]);
  w.checkpoint();
  let input: PlayerInput = { mx: 0, my: 0, run: false, sneak: false, use: false, throwing: false }, held = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (held-- <= 0) { held = r() * 50; input = { mx: Math.floor(r() * 3) - 1, my: Math.floor(r() * 3) - 1, run: r() < 0.3, sneak: r() < 0.2, use: false, throwing: r() < 0.12 }; }
    input = { ...input, use: r() < 0.08 };
    w.step(input, r() < 0.02 ? 0.4 : 1 / 60);
    for (const e of w.drain()) {
      if (e.type === 'room') w.enter(e.to, e.spawn);
      if (e.type === 'open' && e.overlay === 'panel') w.toggleZone(e.id, ZONE_IDS[Math.floor(r() * ZONE_IDS.length)]);
      if (e.type === 'open' && e.overlay === 'terminal') for (let i = 0; i < 6; i++) w.turnTile(e.id, Math.floor(r() * 12));
      if (e.type === 'open' && e.overlay === 'keypad') w.tryCode(e.id, w.keypad(e.id).code);
    }
    w.hud();
    if (w.over) { w.restart(); w.drain(); }
    const p = w.player, at = `${room} seed ${seed} ${t.toFixed(1)}s in ${w.room.id} at ${(p.x / 16).toFixed(2)},${(p.y / 16).toFixed(2)}`;
    if (!Number.isFinite(p.x + p.y)) { wrong.push(`${at}: lost`); break; }
    if (!p.hiddenIn && w.grid.solid(Math.floor(p.x / 16), Math.floor(p.y / 16))) { wrong.push(`${at}: in a wall`); break; }
    for (const d of w.drones) if (!Number.isFinite(d.x + d.y + d.facing) || w.grid.solid(Math.floor(d.x / 16), Math.floor(d.y / 16))) { wrong.push(`${at}: drone ${d.id} at ${(d.x / 16).toFixed(2)},${(d.y / 16).toFixed(2)}`); break; }
    if (wrong.length) break;
  }
  return wrong;
};

/** Raise this for a long soak. */
const SEEDS = 1;

describe('a careless player', () => {
  for (const room of Object.keys(ROOMS) as RoomId[]) it(`breaks nothing starting in ${room}`, () => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) for (const escape of [false, true]) wrong.push(...monkey(room, seed, escape));
    expect(wrong).toEqual([]);
  }, 600000);
});
