// What is open, given the saved state. Used by the live game and by the solver, so they cannot disagree.
import type { Dir, DoorObj, DuctObj, GameState, LaserObj, MaglockObj, ZoneId } from './types';

export type GateState = Pick<GameState, 'zones' | 'items' | 'flags' | 'logs' | 'wedgedDoor'>;

export const isOn = (s: Pick<GameState, 'zones'>, zone: ZoneId | null): boolean => zone === null || s.zones[zone];

/** `from` is the side the player stands on. */
export function doorOpens(door: DoorObj, s: GateState, from: Dir): 'yes' | 'unpowered' | 'card' | 'code' {
  if (s.wedgedDoor === door.id) return 'yes';
  if (!isOn(s, door.zone)) return 'unpowered';
  if (door.card && !s.items.includes(door.card)) return 'card';
  if (door.code && door.keypadSide === from && !s.logs.includes(door.code)) return 'code';
  return 'yes';
}
export const ductOpens = (o: DuctObj, s: GateState): boolean => o.fanZone === null || !s.zones[o.fanZone];
/** Dead for good once the reactor restarts: a beam coming back after a blackout could shut someone in. */
export const laserBlocks = (o: LaserObj, s: GateState): boolean => s.zones[o.zone] && !s.flags.includes('laser') && !s.flags.includes('restarted');
export const maglockOpens = (o: MaglockObj, s: GateState, from: Dir): boolean => from === o.insideDir || o.zones.every((z) => !s.zones[z]);
export const containerBlocks = (s: GateState): boolean => !s.flags.includes('crane');
