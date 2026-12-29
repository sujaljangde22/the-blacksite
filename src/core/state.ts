import type { Flag, GameState, ItemId, RoomDef, RoomId, TerminalId, ZoneId } from './types';
import { TILE } from './types';
import { BOARDS, isSolved } from './circuit';
import { ESCAPE, PLAYER } from './config';
import { RoomGrid } from './grid';
import { footprint } from './solid';
import { LOGS } from '../content/logs';
import { ROOMS } from '../content/rooms';
import { FEEDS_LINKED, FEEDS_UNLINKED, PANEL_GROUPS, START_ZONES, ZONE_IDS } from '../content/zones';

export const newState = (): GameState => ({
  version: 1, room: 'lab', at: { x: 0, y: 0, dir: 's' }, zones: { ...START_ZONES }, items: [], bolts: 0, wedgedDoor: null,
  openDoors: [], flags: [], logs: [], taken: [], boards: {}, visited: [], escape: null, stats: { time: 0, spotted: 0, caught: 0 },
});
export const clone = (s: GameState): GameState => structuredClone(s);

/** What goes to storage: the last checkpoint, and the start of the escape so it can be retried with full time. */
export interface SaveFile { checkpoint: GameState; escapeStart: GameState | null }

const ROOM_IDS = Object.keys(ROOMS) as RoomId[];
const ITEMS: ItemId[] = ['card1', 'card2', 'wedge', 'fuse'];
const FLAGS: Flag[] = ['crane', 'laser', 'linked', 'hatch', 'valve1', 'valve2', 'valve3', 'primed', 'restarted', 'liftCalled', 'liftHere'];
const SOLVED: Record<TerminalId, Flag> = { laser: 'laser', grid: 'linked', pump: 'primed' };
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The right shape and version. A damaged or foreign save fails here and is treated as no save. */
export function isState(v: unknown): v is GameState {
  if (!obj(v) || v.version !== 1 || !ROOM_IDS.includes(v.room as RoomId)) return false;
  if (!obj(v.at) || !num(v.at.x) || !num(v.at.y) || !['n', 'e', 's', 'w'].includes(v.at.dir as string)) return false;
  const zones = v.zones, stats = v.stats, boards = v.boards;
  if (!obj(zones) || !ZONE_IDS.every((z: ZoneId) => typeof zones[z] === 'boolean')) return false;
  if (!strings(v.items) || !strings(v.flags) || !strings(v.openDoors) || !strings(v.logs) || !strings(v.taken) || !strings(v.visited)) return false;
  if (!num(v.bolts) || !(v.wedgedDoor === null || typeof v.wedgedDoor === 'string')) return false;
  if (!obj(boards) || !Object.values(boards).every((b) => Array.isArray(b) && b.every(num))) return false;
  if (!(v.escape === null || (obj(v.escape) && num(v.escape.remaining) && strings(v.escape.usedPanels)))) return false;
  return obj(stats) && num(stats.time) && num(stats.spotted) && num(stats.caught);
}

// ------------------------------------------------------------------ mending
// The game trusts its state completely, so what comes back from storage is put in order first. A save the game
// wrote itself passes through unchanged; anything else is moved to the nearest state that can still be finished.

const objects = ROOM_IDS.flatMap((r) => ROOMS[r].objects);
const known = <T extends string>(list: string[], all: readonly T[]): T[] => [...new Set(list)].filter((x): x is T => all.includes(x as T));
const ids = (kind: string): string[] => objects.filter((o) => o.kind === kind).map((o) => o.id);
const MANUAL = objects.flatMap((o) => (o.kind === 'door' && o.zone === null ? [o.id] : []));
const WEDGEABLE = objects.flatMap((o) => (o.kind === 'door' && o.zone !== null && !o.crossRoom ? [o.id] : []));

/** Is this somewhere the game could have saved: connected, with every door shut, to an entrance, a panel or a switch? */
function standsWell(room: RoomDef, x: number, y: number): boolean {
  const g = new RoomGrid(room), seen = new Uint8Array(g.w * g.h), todo: [number, number][] = [];
  const add = (tx: number, ty: number): void => { if (!g.solid(tx, ty) && !seen[ty * g.w + tx]) { seen[ty * g.w + tx] = 1; todo.push([tx, ty]); } };
  for (const s of Object.values(room.spawns)) add(s.x, s.y);
  for (const o of room.objects) if (o.kind === 'panel' || o.kind === 'switch' || o.kind === 'duct') {
    const r = footprint(o);
    for (let ty = r.y - 1; ty <= r.y + r.h; ty++) for (let tx = r.x - 1; tx <= r.x + r.w; tx++) add(tx, ty);
  }
  for (let t = todo.pop(); t; t = todo.pop()) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(t[0] + dx, t[1] + dy);
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  // A step away is close enough: the game slides a player who is caught in a doorway to clear floor.
  for (let j = ty - 1; j <= ty + 1; j++) for (let i = tx - 1; i <= tx + 1; i++) if (g.inside(i, j) && seen[j * g.w + i]) return true;
  return false;
}

/** What someone must have on them to be in a room at all. */
const COULD_REACH: Record<RoomId, (s: GameState) => boolean> = {
  lab: () => true,
  storage: (s) => s.items.includes('card1'),
  security: (s) => s.items.includes('card1'),
  reactor: (s) => s.items.includes('card1') && s.items.includes('card2'),
  lift: (s) => s.items.includes('card1') && s.flags.includes('linked'),
};

function mend(v: GameState): GameState {
  const has = (f: Flag): boolean => s.flags.includes(f), set = (f: Flag): void => { if (!has(f)) s.flags.push(f); };
  const whole = (n: number): number => Math.max(0, Math.floor(n));
  const s: GameState = {
    version: 1, room: v.room, at: { x: v.at.x, y: v.at.y, dir: v.at.dir },
    zones: Object.fromEntries(ZONE_IDS.map((z) => [z, v.zones[z]])) as Record<ZoneId, boolean>,
    items: known(v.items, ITEMS), bolts: Math.min(PLAYER.maxBolts, whole(v.bolts)),
    wedgedDoor: v.wedgedDoor !== null && WEDGEABLE.includes(v.wedgedDoor) ? v.wedgedDoor : null,
    openDoors: known(v.openDoors, MANUAL), flags: known(v.flags, FLAGS), logs: known(v.logs, LOGS.map((l) => l.id)),
    taken: known(v.taken, ids('pickup')), boards: {}, visited: known(v.visited, ROOM_IDS), escape: null,
    stats: { time: Math.min(359999, Math.max(0, v.stats.time)), spotted: whole(v.stats.spotted), caught: whole(v.stats.caught) },
  };

  // Something taken is either carried or, for the wedge, in a door. Otherwise it would be gone for good.
  if (s.wedgedDoor) s.items = s.items.filter((i) => i !== 'wedge');
  for (const o of objects) if (o.kind === 'pickup' && o.item !== 'bolts') {
    const mine = s.items.includes(o.item) || (o.item === 'wedge' && s.wedgedDoor !== null);
    if (mine && !s.taken.includes(o.id)) s.taken.push(o.id);
    else if (!mine && s.taken.includes(o.id)) s.items.push(o.item);
  }

  // A finished puzzle and its result go together: neither can be done a second time.
  for (const t of Object.keys(BOARDS) as TerminalId[]) {
    const b = v.boards[t];
    if (!b || b.length !== BOARDS[t].start.length) continue;
    s.boards[t] = b.map((n) => ((Math.round(n) % 4) + 4) % 4);
    if (isSolved(BOARDS[t], s.boards[t]!)) set(SOLVED[t]);
  }
  if (has('valve1') && has('valve2') && has('valve3')) set('primed');

  // The lift is never on its way at a checkpoint, and the escape runs exactly when the reactor does.
  s.flags = s.flags.filter((f) => f !== 'liftCalled' && f !== 'liftHere');
  if (has('restarted') || v.escape) {
    set('restarted'); set('primed'); set('linked');
    const most = ESCAPE.time + ESCAPE.relaxedExtra, left = v.escape?.remaining ?? ESCAPE.time;
    s.escape = { remaining: Math.min(most, Math.max(ESCAPE.minAtCheckpoint, left)), usedPanels: known(v.escape?.usedPanels ?? [], ids('panel')) };
    for (const z of ZONE_IDS) s.zones[z] = true;
  } else {
    const limit = (zones: ZoneId[], feeds: number): void => { for (const z of zones.filter((q) => s.zones[q]).slice(feeds)) s.zones[z] = false; };
    if (has('linked')) limit(ZONE_IDS, FEEDS_LINKED + (s.items.includes('fuse') ? 1 : 0));
    else for (const g of Object.values(PANEL_GROUPS)) limit(g, FEEDS_UNLINKED);
    // Zones no panel can reach yet are dark.
    if (!has('linked')) for (const z of ZONE_IDS) if (!Object.values(PANEL_GROUPS).some((g) => g.includes(z))) s.zones[z] = false;
  }

  const back = (room: RoomId): void => {
    const p = Object.values(ROOMS[room].spawns)[0];
    s.room = room; s.at = { x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE, dir: p.dir };
  };
  if (!COULD_REACH[s.room](s)) back('lab');
  else if (!standsWell(ROOMS[s.room], s.at.x, s.at.y)) back(s.room);
  // Until the grid is linked the Reactor has no working panel, and its door runs on the Loading Bay.
  if (s.room === 'reactor' && !has('linked')) { s.zones.bay = true; s.zones.cold = false; }
  if (!s.visited.includes(s.room)) s.visited.push(s.room);
  return s;
}

export function parseSave(raw: string | null): SaveFile | null {
  try {
    const v: unknown = JSON.parse(raw ?? '');
    if (!obj(v) || !isState(v.checkpoint)) return null;
    const checkpoint = mend(v.checkpoint);
    // Only of use during the escape. If it is missing, retrying goes back to the checkpoint instead.
    const escapeStart = checkpoint.escape && isState(v.escapeStart) && v.escapeStart.escape ? mend(v.escapeStart) : null;
    return { checkpoint, escapeStart };
  } catch { return null; }
}

// ------------------------------------------------------------------ storage

const KEY = 'blacksite.save.v1';
/** The newest save when the browser would not take it (storage blocked or full), so Continue still works on this visit. */
let held: string | null = null;

export function loadSave(): SaveFile | null {
  if (held !== null) return parseSave(held);
  try { return parseSave(localStorage.getItem(KEY)); } catch { return null; }
}
/** False when the save will not outlast this visit. */
export function storeSave(f: SaveFile): boolean {
  const text = JSON.stringify(f);
  try { localStorage.setItem(KEY, text); held = null; return true; } catch { held = text; return false; }
}
export function clearSave(): void {
  held = null;
  try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}
