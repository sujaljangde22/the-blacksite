import type { RoomDef, RoomId } from '../src/core/types';
import { newState } from '../src/core/state';
import { World, NO_INPUT, type PlayerInput } from '../src/core/world';
import type { GameEvent, GameState } from '../src/core/types';

/**
 * A small test site. Left half is 'ward', right half is 'test', with a powered door (test) in the wall between.
 * Column 15-16 is the wall. The player starts at 3,5.
 */
export const testRoom = (over: Partial<RoomDef> = {}): RoomDef => ({
  id: 'lab', name: 'Test room',
  grid: [
    '################################',
    '################################',
    '################################',
    '#..............##..............#',
    '#..............##..............#',
    '#..............##..............#',
    '#..............##..............#',
    '#..............##..............#',
    '#..............##..............#',
    '#..............##..............#',
    '#..............##..............#',
    '################################',
  ],
  zones: [{ zone: 'ward', x: 0, y: 0, w: 16, h: 12 }, { zone: 'test', x: 16, y: 0, w: 16, h: 12 }],
  spawns: { start: { x: 3, y: 5, dir: 'e' } },
  objects: [
    { kind: 'door', id: 'door', x: 15, y: 5, w: 2, h: 2, axis: 'v', zone: 'test' },
    { kind: 'panel', id: 'panel', x: 1, y: 3, group: 'lab' },
    { kind: 'hide', id: 'locker', x: 13, y: 3, style: 'locker' },
    { kind: 'debris', id: 'glass', x: 6, y: 9, w: 2, h: 2, style: 'glass' },
  ],
  decor: [], drones: [], cameras: [],
  lights: [{ x: 7, y: 6, r: 9, zone: 'ward', tint: 'cold' }, { x: 23, y: 6, r: 9, zone: 'test', tint: 'cold' }],
  ...over,
});
export const makeWorld = (room: Partial<RoomDef> = {}, state: Partial<GameState> = {}, relaxed = false): World => {
  const lab = testRoom(room);
  const rooms = { lab, storage: { ...lab, id: 'storage' }, security: { ...lab, id: 'security' }, reactor: { ...lab, id: 'reactor' }, lift: { ...lab, id: 'lift' } } as Record<RoomId, RoomDef>;
  return new World(rooms, { fresh: structuredClone({ ...newState(), ...state }) }, { relaxed });
};
export const run = (w: World, seconds: number, input: Partial<PlayerInput> = {}): GameEvent[] => {
  const out: GameEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) { w.step({ ...NO_INPUT, ...input }, 1 / 60); out.push(...w.drain()); }
  return out;
};
export const put = (w: World, tx: number, ty: number): void => { w.player.x = (tx + 0.5) * 16; w.player.y = (ty + 0.5) * 16; };
export const use = (w: World): GameEvent[] => { w.step({ ...NO_INPUT, use: true }, 1 / 60); return [...w.drain(), ...run(w, 1)]; };
