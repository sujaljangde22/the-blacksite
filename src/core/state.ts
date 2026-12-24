import type { Flag, GameState, ItemId, RoomId, ZoneId } from './types';
import { START_ZONES, ZONE_IDS } from '../content/zones';

export const newState = (): GameState => ({
  version: 1, room: 'lab', at: { x: 0, y: 0, dir: 's' }, zones: { ...START_ZONES }, items: [], bolts: 0, wedgedDoor: null,
  openDoors: [], flags: [], logs: [], taken: [], boards: {}, visited: [], escape: null, stats: { time: 0, spotted: 0, caught: 0 },
});
export const clone = (s: GameState): GameState => structuredClone(s);

/** What goes to storage: the last checkpoint, and the start of the escape so it can be retried with full time. */
export interface SaveFile { checkpoint: GameState; escapeStart: GameState | null }

const ROOMS: RoomId[] = ['lab', 'storage', 'security', 'reactor', 'lift'];
const ITEMS: ItemId[] = ['card1', 'card2', 'wedge', 'fuse'];
const FLAGS: Flag[] = ['crane', 'laser', 'linked', 'hatch', 'valve1', 'valve2', 'valve3', 'primed', 'restarted', 'liftCalled', 'liftHere'];
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A damaged or foreign save is treated as no save. */
export function isState(v: unknown): v is GameState {
  if (!obj(v) || v.version !== 1 || !ROOMS.includes(v.room as RoomId)) return false;
  if (!obj(v.at) || !num(v.at.x) || !num(v.at.y) || !['n', 'e', 's', 'w'].includes(v.at.dir as string)) return false;
  const zones = v.zones, stats = v.stats, boards = v.boards;
  if (!obj(zones) || !ZONE_IDS.every((z: ZoneId) => typeof zones[z] === 'boolean')) return false;
  if (!strings(v.items) || !v.items.every((i) => ITEMS.includes(i as ItemId))) return false;
  if (!strings(v.flags) || !v.flags.every((f) => FLAGS.includes(f as Flag))) return false;
  if (!strings(v.openDoors) || !strings(v.logs) || !strings(v.taken) || !strings(v.visited)) return false;
  if (!num(v.bolts) || !(v.wedgedDoor === null || typeof v.wedgedDoor === 'string')) return false;
  if (!obj(boards) || !Object.values(boards).every((b) => Array.isArray(b) && b.every(num))) return false;
  if (!(v.escape === null || (obj(v.escape) && num(v.escape.remaining) && strings(v.escape.usedPanels)))) return false;
  return obj(stats) && num(stats.time) && num(stats.spotted) && num(stats.caught);
}
export function parseSave(raw: string | null): SaveFile | null {
  try {
    const v: unknown = JSON.parse(raw ?? '');
    if (!obj(v) || !isState(v.checkpoint)) return null;
    return { checkpoint: v.checkpoint, escapeStart: isState(v.escapeStart) ? v.escapeStart : null };
  } catch { return null; }
}
const KEY = 'blacksite.save.v1';
export function loadSave(): SaveFile | null { try { return parseSave(localStorage.getItem(KEY)); } catch { return null; } }
export function storeSave(f: SaveFile): void { try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* storage blocked: play on without saving */ } }
export function clearSave(): void { try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ } }
