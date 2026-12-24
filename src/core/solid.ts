// Footprints and what they block. Shared by the simulation, the room checks and the solver.
import type { RoomObject } from './types';

export interface Rect { x: number; y: number; w: number; h: number }
export function footprint(o: RoomObject): Rect {
  if ('w' in o) return { x: o.x, y: o.y, w: o.w, h: o.h };
  return { x: o.x, y: o.y, w: o.kind === 'hide' && o.style === 'gurney' ? 2 : 1, h: 1 };
}
/** Stand on the floor and always block walking. */
const FIXED = new Set<RoomObject['kind']>(['panel', 'terminal', 'switch', 'bin', 'hide', 'machine']);
/** Block walking until something changes: doors, lift, maglock (in walls), container, laser (on floor). */
const GATES = new Set<RoomObject['kind']>(['door', 'lift', 'maglock', 'container', 'laser']);
export const isFixed = (o: RoomObject): boolean => FIXED.has(o.kind);
export const isGate = (o: RoomObject): boolean => GATES.has(o.kind);
/** Tall enough to block sight and light while it blocks walking. Lasers and low things do not. */
export const isTall = (o: RoomObject): boolean =>
  o.kind === 'door' || o.kind === 'lift' || o.kind === 'maglock' || o.kind === 'container' || (o.kind === 'hide' && o.style === 'locker');
