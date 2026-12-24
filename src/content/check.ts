// Finds mistakes in a room before a player does. Each problem is one plain sentence with the tile it is about.
import { SENSE } from '../core/config';
import { isFloor as notWall } from '../core/grid';
import { canSee, falloff, type SightGrid } from '../core/sight';
import { footprint, isFixed, isTall, type Rect } from '../core/solid';
import { DECOR, TILE, type DecorDef, type DecorKey, type LightDef, type RoomDef, type RoomId, type RoomObject, type ZoneId } from '../core/types';

const FLOOR_CHARS = '._:,~';
export const decorDef = (key: DecorKey): DecorDef => DECOR[key];
export const decorRect = (d: { key: DecorKey; x: number; y: number }): Rect => ({ x: d.x, y: d.y, w: DECOR[d.key].w, h: DECOR[d.key].h });

/** Objects cut into a wall: their footprint is '#' in the grid. */
const IN_WALL = new Set<RoomObject['kind']>(['door', 'maglock', 'lift']);
/** Objects the player presses E on, apart from doors. */
const USABLE = new Set<RoomObject['kind']>(['panel', 'terminal', 'switch', 'machine', 'pickup', 'bin', 'log', 'hide', 'duct', 'hatch']);
export const FRONT: Record<'n' | 'e' | 's' | 'w', readonly [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** Tile lookups for a room at rest: every door shut, the container still in place. */
export class RoomMap {
  readonly w: number;
  readonly h: number;
  /** Walls, solid decor and fixed objects. Containers and lasers are not in here. */
  readonly solid: Uint8Array;
  readonly container: Uint8Array;
  readonly opaque: Uint8Array;
  readonly sight: SightGrid;
  readonly room: RoomDef;

  constructor(room: RoomDef) {
    this.room = room;
    this.h = room.grid.length;
    this.w = Math.max(0, ...room.grid.map((r) => r.length));
    const n = this.w * this.h;
    this.solid = new Uint8Array(n);
    this.container = new Uint8Array(n);
    this.opaque = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (!this.floor(i % this.w, Math.floor(i / this.w))) this.solid[i] = this.opaque[i] = 1;
    for (const d of room.decor) {
      this.each(decorRect(d), (i) => {
        if (DECOR[d.key].solid) this.solid[i] = 1;
        if (DECOR[d.key].opaque) this.opaque[i] = 1;
      });
    }
    for (const o of room.objects) {
      if (isFixed(o)) this.each(footprint(o), (i) => { this.solid[i] = 1; });
      if (o.kind === 'container') this.each(footprint(o), (i) => { this.container[i] = 1; });
      if (isTall(o)) this.each(footprint(o), (i) => { this.opaque[i] = 1; });
    }
    this.sight = { w: this.w, h: this.h, opaque: (x, y) => !this.inside(x, y) || this.opaque[y * this.w + x] === 1 };
  }
  at(x: number, y: number): string { return this.room.grid[y]?.[x] ?? ' '; }
  inside(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  floor(x: number, y: number): boolean { return notWall(this.at(x, y)); }
  /** Floor with nothing solid on it. */
  free(x: number, y: number): boolean { return this.inside(x, y) && this.solid[y * this.w + x] === 0; }
  /** A wall tile drawn as an upright face: floor lies one or two tiles directly south. */
  face(x: number, y: number): boolean { return this.at(x, y) === '#' && (this.floor(x, y + 1) || (this.at(x, y + 1) === '#' && this.floor(x, y + 2))); }
  each(r: Rect, fn: (i: number, x: number, y: number) => void): void {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (this.inside(x, y)) fn(y * this.w + x, x, y);
  }
  every(r: Rect, test: (x: number, y: number) => boolean): boolean {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!test(x, y)) return false;
    return true;
  }
  zone(x: number, y: number): ZoneId | null {
    return this.room.zones.find((z) => x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h)?.zone ?? null;
  }
  get all(): Rect { return { x: 0, y: 0, w: this.w, h: this.h }; }
}

const mid = (t: number) => (t + 0.5) * TILE;
const holds = (r: Rect, x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
export const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The tiles directly in front of an opening: north and south sides for 'h', west and east for 'v'. */
export function doorSides(o: Rect & { axis: 'h' | 'v' }): [Rect, Rect] {
  return o.axis === 'h'
    ? [{ x: o.x, y: o.y - 1, w: o.w, h: 1 }, { x: o.x, y: o.y + o.h, w: o.w, h: 1 }]
    : [{ x: o.x - 1, y: o.y, w: 1, h: o.h }, { x: o.x + o.w, y: o.y, w: 1, h: o.h }];
}

/**
 * Brightness of every tile centre with the given fixtures on. `sum` adds overlapping lights, `max` takes the strongest.
 * Rotating shields count as open. A fixture mounted on opaque decor (the core vessel) shines past that decor.
 */
export function brightness(map: RoomMap, on: (l: LightDef) => boolean): { sum: Float32Array; max: Float32Array } {
  const sum = new Float32Array(map.w * map.h), max = new Float32Array(map.w * map.h);
  for (const l of map.room.lights) {
    if (!on(l)) continue;
    const own = map.room.decor.filter((d) => DECOR[d.key].opaque).map(decorRect).filter((r) => holds(r, l.x, l.y));
    const grid: SightGrid = own.length ? { w: map.w, h: map.h, opaque: (x, y) => map.sight.opaque(x, y) && !own.some((r) => holds(r, x, y)) } : map.sight;
    const r = Math.ceil(l.r);
    map.each({ x: Math.floor(l.x) - r, y: Math.floor(l.y) - r, w: 2 * r + 2, h: 2 * r + 2 }, (i, x, y) => {
      const b = falloff(Math.hypot(x - l.x, y - l.y) / l.r) * (l.power ?? 1);
      if (b <= 0.01 || !canSee(grid, mid(l.x), mid(l.y), mid(x), mid(y))) return;
      sum[i] += b;
      max[i] = Math.max(max[i], b);
    });
  }
  return { sum, max };
}

/**
 * Shares of a zone's walkable floor in shadow and in light while the zone is on.
 * Shadow is judged with lights added together and light with only the strongest one, so both hold whichever way the game mixes them.
 */
export function lightShare(map: RoomMap, zone: ZoneId): { tiles: number; dark: number; lit: number } {
  const all = brightness(map, () => true).sum, own = brightness(map, (l) => l.zone === null || l.zone === zone).max;
  let tiles = 0, dark = 0, lit = 0;
  map.each(map.all, (i, x, y) => {
    if (map.solid[i] || map.zone(x, y) !== zone) return;
    tiles++;
    if (all[i] < SENSE.litAt) dark++;
    if (own[i] > SENSE.litAt) lit++;
  });
  return { tiles, dark: tiles ? dark / tiles : 0, lit: tiles ? lit / tiles : 0 };
}
const pct = (n: number) => `${Math.floor(n * 100)}%`;

export function checkRoom(room: RoomDef): string[] {
  const found = new Set<string>();
  const say = (s: string) => { found.add(s); };
  const map = new RoomMap(room);
  const { w, h } = map;

  // ---- grid
  room.grid.forEach((r, y) => {
    if (r.length !== w) say(`Row ${y} is ${r.length} tiles long, the longest is ${w}.`);
    for (let x = 0; x < r.length; x++) if (r[x] !== '#' && r[x] !== ' ' && !FLOOR_CHARS.includes(r[x])) say(`Unknown tile "${r[x]}" at ${x},${y}.`);
  });
  map.each(map.all, (_, x, y) => {
    if (!map.floor(x, y)) return;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { say(`The outer border is open at ${x},${y}.`); return; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (map.at(x + dx, y + dy) === ' ') say(`Floor at ${x},${y} touches empty space. Put a wall between them.`);
    }
    if (map.at(x, y - 1) === '#' && !map.floor(x, y - 2) && map.at(x, y - 2) !== '#') say(`The wall above ${x},${y} must be two tiles tall so its face can be drawn.`);
    if (map.floor(x, y + 1)) return;
    let t = 1; // thickness of the left-right wall that starts just below this floor
    while (y + t < h && !map.floor(x, y + t)) t++;
    if (y + t < h && t - 1 < 3) say(`The wall below ${x},${y} is ${t - 1} thick with floor on both sides. It must be 3 or more.`);
  });

  // ---- ids and zones
  const ids = new Set<string>();
  for (const { id } of [...room.objects, ...room.drones, ...room.cameras]) {
    if (ids.has(id)) say(`The id "${id}" is used twice.`);
    ids.add(id);
  }
  for (const z of room.zones) if (z.x < 0 || z.y < 0 || z.x + z.w > w || z.y + z.h > h) say(`The ${z.zone} zone rectangle leaves the room.`);

  // ---- objects on the right tiles
  const upright: { name: string; r: Rect; solid: boolean }[] = [], hung: { name: string; r: Rect }[] = [];
  const keepClear: { name: string; r: Rect }[] = [];
  for (const o of room.objects) {
    const r = footprint(o), at = `${r.x},${r.y}`;
    if (!map.every(r, (x, y) => map.inside(x, y))) { say(`${o.id} is out of bounds at ${at}.`); continue; }
    if (IN_WALL.has(o.kind)) {
      if (!map.every(r, (x, y) => map.at(x, y) === '#')) say(`${o.id} at ${at} must be entirely inside wall tiles.`);
      hung.push({ name: o.id, r });
    } else if (o.kind === 'duct') {
      const [dx, dy] = FRONT[o.face];
      if (map.at(o.x, o.y) !== '#') say(`${o.id} at ${at} must be on a wall tile.`);
      if (!map.free(o.x + dx, o.y + dy)) say(`${o.id} at ${at} needs clear floor in front, at ${o.x + dx},${o.y + dy}.`);
      hung.push({ name: o.id, r });
      keepClear.push({ name: `the opening of ${o.id}`, r: { x: o.x + dx, y: o.y + dy, w: 1, h: 1 } });
    } else if (!map.every(r, (x, y) => map.floor(x, y))) say(`${o.id} at ${at} must be on floor.`);
    if (isFixed(o) || o.kind === 'container') upright.push({ name: o.id, r, solid: true });
    if (o.kind === 'pickup' || o.kind === 'log' || o.kind === 'hatch' || o.kind === 'exit' || o.kind === 'laser') keepClear.push({ name: o.id, r });

    if (o.kind === 'door' || o.kind === 'maglock') {
      const across = o.axis === 'h' ? o.w : o.h, through = o.axis === 'h' ? o.h : o.w;
      if (across !== 2) say(`${o.id} must be 2 tiles wide across the opening, not ${across}.`);
      if (o.axis === 'h' && through < 3) say(`${o.id} goes through a left-right wall, so it must be 3 or more tall.`);
      for (const side of doorSides(o)) {
        if (!map.every(side, (x, y) => map.floor(x, y))) say(`${o.id} has no floor on the side at ${side.x},${side.y}.`);
        keepClear.push({ name: `the doorway of ${o.id}`, r: side });
      }
    }
    if (o.kind === 'lift') {
      const front = { x: o.x, y: o.y + o.h, w: o.w, h: 1 };
      if (o.w !== 4 || o.h !== 3) say(`${o.id} must be 4 wide and 3 tall.`);
      if (!map.every(front, (x, y) => map.floor(x, y))) say(`${o.id} needs floor along its south side.`);
      keepClear.push({ name: `the front of ${o.id}`, r: front });
    }
    if (o.kind === 'laser') {
      const ends = (a: Rect, b: Rect) => map.every(a, (x, y) => !map.floor(x, y)) && map.every(b, (x, y) => !map.floor(x, y));
      const acrossX = ends({ x: o.x - 1, y: o.y, w: 1, h: o.h }, { x: o.x + o.w, y: o.y, w: 1, h: o.h });
      const acrossY = ends({ x: o.x, y: o.y - 1, w: o.w, h: 1 }, { x: o.x, y: o.y + o.h, w: o.w, h: 1 });
      if (!acrossX && !acrossY) say(`${o.id} does not reach a wall at both ends, so the player can walk around it.`);
    }
    if (o.kind === 'exit' && !room.objects.some((d) => d.kind === 'door' && doorSides(d).some((s) => overlaps(s, r)))) say(`${o.id} at ${at} is not directly behind a door.`);
    if (o.kind === 'door' && o.crossRoom && !room.objects.some((e) => e.kind === 'exit' && doorSides(o).some((s) => overlaps(s, footprint(e))))) {
      say(`${o.id} leads to another room but has no exit behind it.`);
    }
  }
  for (const [name, s] of Object.entries(room.spawns)) {
    if (!map.floor(s.x, s.y)) say(`Spawn ${name} at ${s.x},${s.y} is not on floor.`);
    keepClear.push({ name: `spawn ${name}`, r: { x: s.x, y: s.y, w: 1, h: 1 } });
  }

  // ---- decor, and nothing solid on top of anything else
  for (const c of room.cameras) {
    if (!map.face(c.x, c.y)) say(`${c.id} at ${c.x},${c.y} is not on a wall face.`);
    hung.push({ name: c.id, r: { x: c.x, y: c.y, w: 1, h: 1 } });
  }
  for (const d of room.decor) {
    const def = decorDef(d.key), r = decorRect(d), name = `${d.key} at ${d.x},${d.y}`;
    if (!map.every(r, (x, y) => map.inside(x, y))) { say(`${name} is out of bounds.`); continue; }
    if (def.layer === 'wall') {
      if (!map.every(r, (x, y) => map.face(x, y))) say(`${name} is not entirely on a wall face.`);
      hung.push({ name, r });
    } else if (def.layer !== 'over') {
      if (!map.every(r, (x, y) => map.floor(x, y))) say(`${name} is not entirely on floor.`);
      if (def.layer === 'stand' || def.solid) upright.push({ name, r, solid: def.solid });
    }
  }
  for (const list of [upright, hung]) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    if (overlaps(list[i].r, list[j].r)) say(`${list[j].name} overlaps ${list[i].name}.`);
  }
  for (const b of upright) if (b.solid) for (const k of keepClear) if (overlaps(b.r, k.r)) say(`${b.name} blocks ${k.name}.`);

  // ---- lanes two tiles wide between everything the player needs, with every gate open
  const shut = new Uint8Array(map.solid);
  for (const o of room.objects) if (o.kind === 'door' || o.kind === 'maglock') map.each(footprint(o), (i) => { shut[i] = 0; });
  const clear = (x: number, y: number) => map.inside(x, y) && shut[y * w + x] === 0;
  const wide = new Uint8Array(w * h);
  const first = Object.values(room.spawns)[0];
  if (!first) say('The room has no spawn point.');
  else {
    const seen = new Uint8Array(w * h), queue: [number, number][] = [];
    const push = (x: number, y: number) => {
      if (!clear(x, y) || !clear(x + 1, y) || !clear(x, y + 1) || !clear(x + 1, y + 1) || seen[y * w + x]) return;
      seen[y * w + x] = 1;
      queue.push([x, y]);
    };
    for (let r = 1; r <= 3 && !queue.length; r++) for (let dy = -r; dy < r; dy++) for (let dx = -r; dx < r; dx++) if (!queue.length) push(first.x + dx, first.y + dy);
    while (queue.length) {
      const [x, y] = queue.pop()!;
      map.each({ x, y, w: 2, h: 2 }, (i) => { wide[i] = 1; });
      push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
    }
  }
  /** At most two steps of squeezing from this tile to the wide lanes. */
  const joined = (x0: number, y0: number): boolean => {
    let ring: [number, number][] = [[x0, y0]];
    for (let step = 0; step <= 2; step++) {
      const next: [number, number][] = [];
      for (const [x, y] of ring) {
        if (!clear(x, y)) continue;
        if (wide[y * w + x]) return true;
        next.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
      ring = next;
    }
    return false;
  };
  for (const [name, s] of Object.entries(room.spawns)) if (map.floor(s.x, s.y) && !joined(s.x, s.y)) say(`Spawn ${name} is not joined to the rest of the room by lanes 2 tiles wide.`);
  for (const o of room.objects) {
    const r = footprint(o);
    if (USABLE.has(o.kind)) {
      const beside: [number, number][] = [];
      if (o.kind === 'pickup' || o.kind === 'log' || o.kind === 'hatch') beside.push([o.x, o.y]);
      if (o.kind === 'duct') beside.push([o.x + FRONT[o.face][0], o.y + FRONT[o.face][1]]);
      else {
        for (let x = r.x; x < r.x + r.w; x++) beside.push([x, r.y - 1], [x, r.y + r.h]);
        for (let y = r.y; y < r.y + r.h; y++) beside.push([r.x - 1, y], [r.x + r.w, y]);
      }
      const stand = beside.filter(([x, y]) => map.free(x, y));
      if (!stand.length) say(`${o.id} has no free floor tile beside it to stand on.`);
      else if (!stand.some(([x, y]) => joined(x, y))) say(`${o.id} cannot be reached by lanes 2 tiles wide.`);
    }
    if (o.kind === 'door' || o.kind === 'maglock') {
      for (const s of doorSides(o)) if (map.floor(s.x, s.y) && !joined(s.x, s.y)) say(`${o.id} is not joined to the rest of the room by lanes 2 tiles wide at ${s.x},${s.y}.`);
    }
  }

  // ---- patrol routes
  const REACH = 7;
  for (const d of room.drones) {
    const doors = room.objects.filter((o) => o.kind === 'door' && o.zone === d.zone && !o.crossRoom).map(footprint);
    const ok = (px: number, py: number) => {
      const x = Math.floor(px / TILE), y = Math.floor(py / TILE);
      return (map.free(x, y) && !map.container[y * w + x]) || doors.some((r) => holds(r, x, y));
    };
    if (d.route.length < 2) say(`${d.id} needs at least two waypoints.`);
    d.route.forEach(([x, y], i) => {
      if (!map.free(x, y)) say(`Waypoint ${i} of ${d.id} at ${x},${y} is not on clear floor.`);
      if (d.type === 'orderly' && map.zone(x, y) !== d.zone) say(`Waypoint ${i} of ${d.id} at ${x},${y} is outside its zone, ${d.zone}.`);
      if (!d.escapeOnly) for (const [name, s] of Object.entries(room.spawns)) {
        if (Math.hypot(s.x - x, s.y - y) <= 6 && canSee(map.sight, mid(x), mid(y), mid(s.x), mid(s.y))) say(`Waypoint ${i} of ${d.id} at ${x},${y} is within 6 tiles and in view of spawn ${name}.`);
      }
      if (i === d.route.length - 1 && (d.pingPong || d.route.length < 3)) return;
      const [nx, ny] = d.route[(i + 1) % d.route.length];
      const n = Math.max(1, Math.ceil((Math.hypot(nx - x, ny - y) * TILE) / 2));
      for (let k = 0; k <= n; k++) {
        const px = mid(x + ((nx - x) * k) / n), py = mid(y + ((ny - y) * k) / n);
        if (ok(px - REACH, py - REACH) && ok(px + REACH, py - REACH) && ok(px - REACH, py + REACH) && ok(px + REACH, py + REACH)) continue;
        say(`${d.id} hits something at ${(px / TILE).toFixed(1)},${(py / TILE).toFixed(1)} on the way from ${x},${y} to ${nx},${ny}.`);
        break;
      }
    });
  }

  // ---- light
  for (const l of room.lights) {
    const tx = Math.floor(l.x), ty = Math.floor(l.y);
    if (!map.floor(tx, ty)) say(`The light at ${l.x},${l.y} is not over floor, so walls swallow it.`);
    else if (!l.rotor && map.opaque[ty * w + tx]) say(`The light at ${l.x},${l.y} is inside something that blocks light.`);
  }
  for (const zone of new Set(room.zones.map((z) => z.zone))) {
    const n = room.lights.filter((l) => l.zone === zone).length;
    if (n < 3) say(`The ${zone} zone has ${n} lights. It needs at least 3.`);
    const s = lightShare(map, zone);
    if (s.dark < 0.2) say(`Only ${pct(s.dark)} of the ${zone} floor is in shadow when it is on. It needs 20%.`);
    if (s.lit < 0.4) say(`Only ${pct(s.lit)} of the ${zone} floor is lit when it is on. It needs 40%.`);
  }
  return [...found];
}

// ---------------------------------------------------------------- the agreed ids

type Need = [id: string, kind: RoomObject['kind'], also?: Record<string, unknown>];
interface Needs { zones: ZoneId[]; spawns: string[]; drones: string[]; cameras: string[]; objects: Need[] }
const NEEDS: Record<RoomId, Needs> = {
  lab: {
    zones: ['ward', 'test'], spawns: ['start', 'from-storage', 'from-hatch', 'from-lift'], drones: ['orderly-lab'], cameras: [],
    objects: [
      ['panel-lab', 'panel', { group: 'lab' }], ['lab-ward-door', 'door', { zone: null }], ['lab-test-door', 'door', { zone: null }],
      ['lab-office', 'door', { zone: 'test' }], ['duct-ward', 'duct', { fanZone: 'ward' }], ['duct-office', 'duct', { fanZone: 'ward' }],
      ['lab-storage', 'door', { zone: 'ward', card: 'card1', crossRoom: true }], ['lab-lift', 'door', { zone: 'lobby', crossRoom: true }],
      ['hatch-lab', 'hatch'], ['log01', 'log', { log: 'log01' }], ['log02', 'log', { log: 'log02' }], ['card1', 'pickup', { item: 'card1' }],
    ],
  },
  storage: {
    zones: ['bay', 'cold'], spawns: ['from-lab', 'from-security', 'from-reactor'], drones: ['orderly-bay-1', 'orderly-bay-2', 'orderly-cold'], cameras: [],
    objects: [
      ['panel-storage', 'panel', { group: 'storage' }], ['storage-lab', 'door', { zone: 'ward', card: 'card1', crossRoom: true }],
      ['bolts-1', 'pickup', { item: 'bolts' }], ['crane', 'switch', { action: 'crane', zone: 'bay' }], ['wedge', 'pickup', { item: 'wedge' }],
      ['container', 'container'], ['storage-cold', 'door', { zone: 'cold' }], ['log03', 'log', { log: 'log03' }], ['duct-cold', 'duct', { fanZone: 'cold' }],
      ['storage-security', 'door', { zone: 'cold', code: 'log03', crossRoom: true }], ['storage-reactor', 'door', { zone: 'bay', card: 'card2', crossRoom: true }],
      ['night-mag', 'maglock'], ['fuse', 'pickup', { item: 'fuse' }], ['log09', 'log', { log: 'log09' }], ['log04', 'log', { log: 'log04' }],
    ],
  },
  security: {
    zones: ['check', 'control'], spawns: ['from-storage', 'from-hatch'], drones: ['porter-check', 'orderly-control'], cameras: ['cam-1', 'cam-2'],
    objects: [
      ['security-storage', 'door', { zone: 'cold', crossRoom: true, code: undefined }], ['duct-check', 'duct', { fanZone: 'cold' }],
      ['panel-security-a', 'panel', { group: 'security' }], ['panel-security-b', 'panel', { group: 'security' }],
      ['laser', 'laser', { zone: 'check' }], ['term-laser', 'terminal', { terminal: 'laser', zone: 'check' }], ['control-door', 'door', { zone: null }],
      ['term-grid', 'terminal', { terminal: 'grid', zone: 'control' }], ['cage-door', 'door', { zone: 'check' }], ['card2', 'pickup', { item: 'card2' }],
      ['hatch-security', 'hatch'], ['log05', 'log', { log: 'log05' }], ['log06', 'log', { log: 'log06' }],
    ],
  },
  reactor: {
    zones: ['pump', 'core'], spawns: ['from-storage'], drones: ['orderly-pump-1', 'orderly-pump-2', 'porter-pump', 'porter-core'], cameras: ['cam-pump'],
    objects: [
      ['reactor-storage', 'door', { zone: 'bay', card: 'card2', crossRoom: true }], ['panel-reactor', 'panel', { group: 'reactor' }],
      ['pump-door', 'door', { zone: null }], ['term-pump', 'terminal', { terminal: 'pump', zone: 'pump' }],
      ['valve1', 'switch', { action: 'valve1', zone: null }], ['valve2', 'switch', { action: 'valve2', zone: null }], ['valve3', 'switch', { action: 'valve3', zone: null }],
      ['core-door', 'door', { zone: null }], ['reactor-switch', 'switch', { action: 'reactor', zone: 'core' }],
      ['log07', 'log', { log: 'log07' }], ['log08', 'log', { log: 'log08' }],
    ],
  },
  lift: {
    zones: ['lobby'], spawns: ['from-lab'], drones: ['orderly-lobby'], cameras: [],
    objects: [
      ['lift-lab', 'door', { zone: 'lobby', crossRoom: true }], ['panel-lift', 'panel', { group: 'lift' }],
      ['lift-call', 'switch', { action: 'liftCall', zone: 'lobby' }], ['lift', 'lift'], ['log10', 'log', { log: 'log10' }],
    ],
  },
};

/** Ids and settings the rest of the game refers to by name. */
export function checkContract(room: RoomDef): string[] {
  const need = NEEDS[room.id], out: string[] = [];
  for (const z of need.zones) if (!room.zones.some((r) => r.zone === z)) out.push(`Missing zone ${z}.`);
  for (const s of need.spawns) if (!room.spawns[s]) out.push(`Missing spawn ${s}.`);
  for (const d of need.drones) if (!room.drones.some((r) => r.id === d)) out.push(`Missing drone ${d}.`);
  for (const c of need.cameras) if (!room.cameras.some((r) => r.id === c)) out.push(`Missing camera ${c}.`);
  for (const [id, kind, also] of need.objects) {
    const o = room.objects.find((r) => r.id === id) as (RoomObject & Record<string, unknown>) | undefined;
    if (!o) { out.push(`Missing ${kind} ${id}.`); continue; }
    if (o.kind !== kind) out.push(`${id} is a ${o.kind}, it should be a ${kind}.`);
    for (const [k, v] of Object.entries(also ?? {})) if (o[k] !== v) out.push(`${id} has ${k} ${String(o[k])}, it should be ${String(v)}.`);
  }
  return out;
}

/** Links between rooms: exits, ducts and hatches must lead somewhere real. Rooms not built yet are skipped. */
export function checkLinks(rooms: Partial<Record<RoomId, RoomDef>>): string[] {
  const out: string[] = [];
  for (const room of Object.values(rooms)) for (const o of room.objects) {
    if (o.kind === 'exit') {
      const to = rooms[o.to];
      if (to && !to.spawns[o.spawn]) out.push(`${room.id}: exit ${o.id} leads to a missing spawn, ${o.to} ${o.spawn}.`);
    } else if (o.kind === 'hatch') {
      const to = rooms[o.to.room];
      if (to && !to.spawns[o.to.spawn]) out.push(`${room.id}: hatch ${o.id} leads to a missing spawn, ${o.to.room} ${o.to.spawn}.`);
    } else if (o.kind === 'duct') {
      const to = rooms[o.to.room], pair = to?.objects.find((p) => p.id === o.to.duct);
      if (!to) continue;
      if (!pair || pair.kind !== 'duct') out.push(`${room.id}: duct ${o.id} leads to a missing duct, ${o.to.room} ${o.to.duct}.`);
      else if (pair.to.room !== room.id || pair.to.duct !== o.id) out.push(`${room.id}: duct ${o.id} and ${pair.id} are not paired both ways.`);
      else if (pair.fanZone !== o.fanZone) out.push(`${room.id}: duct ${o.id} and ${pair.id} have different fans.`);
    }
  }
  return out;
}
