// Proves the game can always be finished. Walks every combination of place, power, items and progress the player can create.
//
// Rooms are cut into regions: areas of floor with every gate shut. Everything else that matters is packed into one number, a
// "config" (power, items, flags, where the wedge is, doors left open by a power cut). For each config the search keeps one bit
// per region the player can be in, which keeps hundreds of thousands of combinations down to a second or so.
import { DOOR, PLAYER } from '../core/config';
import { containerBlocks, doorOpens, ductOpens, laserBlocks, maglockOpens, type GateState } from '../core/gates';
import { footprint } from '../core/solid';
import { TILE, type Dir, type DoorObj, type Flag, type ItemId, type RoomDef, type RoomId, type RoomObject, type ZoneId } from '../core/types';
import { doorSides, FRONT, RoomMap } from './check';
import { FEEDS_LINKED, FEEDS_UNLINKED, PANEL_GROUPS, START_ZONES, ZONE_IDS } from './zones';

export type Rooms = Partial<Record<RoomId, RoomDef>>;

// ---------------------------------------------------------------- packed state

const ZONES = 9, ALL_ZONES = (1 << ZONES) - 1;
const bit = (n: number) => 1 << n;
const CARD1 = bit(9), CARD2 = bit(10), FUSE = bit(11), CODE = bit(12);
const CRANE = bit(13), LASER = bit(14), LINKED = bit(15), HATCH = bit(16), VALVES = [bit(17), bit(18), bit(19)], PRIMED = bit(20), RESTARTED = bit(21);
/** 0 not taken, 1 carried, 2 and up: in that wedgeable door. */
const WEDGE_AT = 22, WEDGE_MASK = 15 << WEDGE_AT;
/** Doors of the current room standing open without power, as a mask over that room's powered doors. Kept above 26 bits. */
const FROZEN = 2 ** 26;
const VALVE_MASK = VALVES[0] | VALVES[1] | VALVES[2];
const zoneBit = (z: ZoneId) => bit(ZONE_IDS.indexOf(z));
const low = (c: number) => c % FROZEN;
const frozenOf = (c: number) => Math.floor(c / FROZEN);

const ITEM_BITS: Record<Exclude<ItemId, 'wedge'>, number> = { card1: CARD1, card2: CARD2, fuse: FUSE };
const FLAG_BITS: [Flag, number][] = [['crane', CRANE], ['laser', LASER], ['linked', LINKED], ['hatch', HATCH], ['primed', PRIMED], ['restarted', RESTARTED]];

// ---------------------------------------------------------------- the map as a graph

interface Region {
  room: RoomId; name: string;
  /** Stands for a room that is not built yet. */
  outside: boolean;
  /** Ids of everything the player can use from here. */
  uses: string[];
}
interface Link {
  id: string; from: number; to: number;
  /** 0 shut, 1 open, 2 open only by luck (guessing the code). */
  state(c: number): 0 | 1 | 2;
  sets: number;
  /** Leaving the room closes anything the power cut left open. */
  leaves: boolean;
}
type Act = (c: number) => number;
interface Use { id: string; region: number; act: Act }

/** A powered door so close to a panel that it can be left standing open by cutting its power within three seconds. */
interface Near { id: string; zone: number; card: number; /** Another room: walking on through it is a jump there. */ jump: number; slot: number }

interface Site {
  regions: Region[];
  links: Link[];
  uses: Use[];
  panels: { id: string; region: number; scope: number; near: Near[] }[];
  wedgeDoors: { door: DoorObj; a: number; b: number; slot: number }[];
  lift: number;
  liftCall: number;
  spawn(room: RoomId, spawn: string): number;
  zoneCount: Uint8Array;
}

/** Remembers a yes/no answer for each combination of the few bits it depends on. */
function memo(bits: number, wedge: number, frozenBit: number, ask: (c: number) => 0 | 1 | 2): (c: number) => 0 | 1 | 2 {
  const table = new Map<number, 0 | 1 | 2>();
  return (c) => {
    if (frozenBit && frozenOf(c) & frozenBit) return 1;
    const key = (low(c) & bits) | (wedge && (low(c) & WEDGE_MASK) >> WEDGE_AT === wedge ? 2 ** 30 : 0);
    let v = table.get(key);
    if (v === undefined) table.set(key, (v = ask(c)));
    return v;
  };
}

function buildSite(rooms: Rooms): Site {
  const regions: Region[] = [], links: Link[] = [], uses: Use[] = [], panels: Site['panels'] = [], wedgeDoors: Site['wedgeDoors'] = [];
  const maps = new Map<RoomId, { map: RoomMap; at: Int16Array; gate: Map<number, RoomObject> }>();
  const outside = new Map<RoomId, number>();
  const outsideRegion = (room: RoomId): number => {
    if (!outside.has(room)) { regions.push({ room, name: `${room} (not built)`, outside: true, uses: [] }); outside.set(room, regions.length - 1); }
    return outside.get(room)!;
  };

  // Flood each room's floor. Containers and lasers are gates, so they split it.
  for (const room of Object.values(rooms)) {
    const map = new RoomMap(room), at = new Int16Array(map.w * map.h).fill(-1), gate = new Map<number, RoomObject>();
    for (const o of room.objects) if (o.kind === 'container' || o.kind === 'laser') map.each(footprint(o), (i) => { gate.set(i, o); });
    const wanted = new Set<number>();
    const want = (x: number, y: number) => { if (map.free(x, y)) wanted.add(y * map.w + x); };
    for (const s of Object.values(room.spawns)) want(s.x, s.y);
    for (const o of room.objects) {
      const r = footprint(o);
      if (o.kind === 'door' && o.crossRoom) { // only the near side; the far side is the exit
        for (const side of doorSides(o)) if (!room.objects.some((e) => e.kind === 'exit' && hits(side, footprint(e)))) want(side.x, side.y);
      } else if (o.kind === 'door' || o.kind === 'maglock') for (const side of doorSides(o)) want(side.x, side.y);
      else if (o.kind === 'duct') want(o.x + FRONT[o.face][0], o.y + FRONT[o.face][1]);
      else if (o.kind === 'container' || o.kind === 'laser') map.each({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 }, (i, x, y) => { if (!gate.has(i)) want(x, y); });
      else if (o.kind === 'pickup' || o.kind === 'log') want(o.x, o.y);
    }
    for (const seed of wanted) {
      if (at[seed] >= 0 || gate.has(seed)) continue;
      const n = regions.length, stack = [seed];
      regions.push({ room: room.id, name: '', outside: false, uses: [] });
      at[seed] = n;
      while (stack.length) {
        const i = stack.pop()!, x = i % map.w, y = Math.floor(i / map.w);
        for (const [dx, dy] of Object.values(FRONT)) {
          const j = (y + dy) * map.w + x + dx;
          if (map.free(x + dx, y + dy) && at[j] < 0 && !gate.has(j)) { at[j] = n; stack.push(j); }
        }
      }
    }
    maps.set(room.id, { map, at, gate });
  }

  const regionAt = (room: RoomId, x: number, y: number): number => {
    const m = maps.get(room)!;
    return m.map.inside(x, y) ? m.at[y * m.map.w + x] : -1;
  };
  const spawnRegion = (room: RoomId, spawn: string): number => {
    const def = rooms[room];
    if (!def) return outsideRegion(room);
    const s = def.spawns[spawn];
    if (!s) throw new Error(`${room} has no spawn ${spawn}`);
    return regionAt(room, s.x, s.y);
  };
  /** Regions from which the game would let the player use this object: feet within reach of its footprint. */
  const usableFrom = (room: RoomId, o: RoomObject): number[] => {
    const { map, at } = maps.get(room)!, r = footprint(o), found = new Set<number>();
    map.each({ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }, (i, x, y) => {
      if (at[i] < 0) return;
      const x0 = x * TILE + (map.free(x - 1, y) ? 0 : PLAYER.halfW), x1 = (x + 1) * TILE - (map.free(x + 1, y) ? 0 : PLAYER.halfW);
      const y0 = y * TILE + (map.free(x, y - 1) ? 0 : PLAYER.halfH), y1 = (y + 1) * TILE - (map.free(x, y + 1) ? 0 : PLAYER.halfH);
      const dx = Math.max(0, r.x * TILE - x1, x0 - (r.x + r.w) * TILE), dy = Math.max(0, r.y * TILE - y1, y0 - (r.y + r.h) * TILE);
      if (Math.hypot(dx, dy) <= PLAYER.reach) found.add(at[i]);
    });
    return [...found];
  };

  /** What gates.ts needs to know, unpacked. */
  const unpack = (c: number): GateState => {
    const b = low(c), wedge = (b & WEDGE_MASK) >> WEDGE_AT;
    const items: ItemId[] = (Object.entries(ITEM_BITS) as [ItemId, number][]).filter(([, v]) => b & v).map(([k]) => k);
    if (wedge === 1) items.push('wedge');
    return {
      zones: Object.fromEntries(ZONE_IDS.map((z, i) => [z, (b & bit(i)) !== 0])) as Record<ZoneId, boolean>,
      items, flags: FLAG_BITS.filter(([, v]) => b & v).map(([k]) => k), logs: b & CODE ? ['log03'] : [],
      wedgedDoor: wedge >= 2 ? wedgeDoors[wedge - 2].door.id : null,
    };
  };

  const link = (id: string, from: number, to: number, state: Link['state'], o: Partial<Link> = {}) => {
    if (from >= 0 && to >= 0 && from !== to) links.push({ id, from, to, state, sets: 0, leaves: false, ...o });
  };

  for (const room of Object.values(rooms)) {
    const { map } = maps.get(room.id)!, at = (x: number, y: number) => regionAt(room.id, x, y);
    const powered = room.objects.filter((o): o is DoorObj => o.kind === 'door' && o.zone !== null);
    for (const o of room.objects) {
      if (o.kind === 'door') {
        const [p, q] = doorSides(o), [sideP, sideQ]: [Dir, Dir] = o.axis === 'h' ? ['n', 's'] : ['w', 'e'];
        const exitBehind = (s: typeof p) => room.objects.find((e) => e.kind === 'exit' && hits(s, footprint(e)));
        const place = (s: typeof p): number => { const e = o.crossRoom ? exitBehind(s) : undefined; return e?.kind === 'exit' ? spawnRegion(e.to, e.spawn) : at(s.x, s.y); };
        const a = place(p), b = place(q), froz = o.zone === null ? 0 : bit(powered.indexOf(o));
        let wedge = 0;
        if (o.zone !== null && !o.crossRoom) { wedgeDoors.push({ door: o, a, b, slot: froz }); wedge = wedgeDoors.length + 1; }
        const bits = (o.zone === null ? 0 : zoneBit(o.zone)) | (o.card && o.card !== 'wedge' ? ITEM_BITS[o.card] : 0) | (o.code ? CODE : 0);
        const from = (side: Dir) => memo(bits, wedge, froz, (c) => { const v = doorOpens(o, unpack(c), side); return v === 'yes' ? 1 : v === 'code' ? 2 : 0; });
        if (!(o.crossRoom && exitBehind(p))) link(o.id, a, b, from(sideP), { leaves: o.crossRoom });
        if (!(o.crossRoom && exitBehind(q))) link(o.id, b, a, from(sideQ), { leaves: o.crossRoom });
      } else if (o.kind === 'maglock') {
        const [p, q] = doorSides(o), [sideP, sideQ]: [Dir, Dir] = o.axis === 'h' ? ['n', 's'] : ['w', 'e'];
        const bits = o.zones.reduce((n, z) => n | zoneBit(z), 0);
        link(o.id, at(p.x, p.y), at(q.x, q.y), memo(bits, 0, 0, (c) => (maglockOpens(o, unpack(c), sideP) ? 1 : 0)));
        link(o.id, at(q.x, q.y), at(p.x, p.y), memo(bits, 0, 0, (c) => (maglockOpens(o, unpack(c), sideQ) ? 1 : 0)));
      } else if (o.kind === 'container' || o.kind === 'laser') {
        const around = new Set<number>(), r = footprint(o);
        map.each({ x: r.x - 1, y: r.y, w: r.w + 2, h: r.h }, (_, x, y) => around.add(at(x, y)));
        map.each({ x: r.x, y: r.y - 1, w: r.w, h: r.h + 2 }, (_, x, y) => around.add(at(x, y)));
        around.delete(-1);
        const state = o.kind === 'container' ? memo(CRANE, 0, 0, (c) => (containerBlocks(unpack(c)) ? 0 : 1)) : memo(LASER | zoneBit(o.zone), 0, 0, (c) => (laserBlocks(o, unpack(c)) ? 0 : 1));
        for (const a of around) for (const b of around) link(o.id, a, b, state);
      } else if (o.kind === 'duct') {
        const pair = rooms[o.to.room]?.objects.find((d) => d.id === o.to.duct);
        const to = !rooms[o.to.room] ? outsideRegion(o.to.room) : pair?.kind === 'duct' ? regionAt(o.to.room, pair.x + FRONT[pair.face][0], pair.y + FRONT[pair.face][1]) : -1;
        for (const from of usableFrom(room.id, o)) link(o.id, from, to, memo(o.fanZone ? zoneBit(o.fanZone) : 0, 0, 0, (c) => (ductOpens(o, unpack(c)) ? 1 : 0)), { leaves: o.to.room !== room.id });
      } else if (o.kind === 'hatch') {
        const to = spawnRegion(o.to.room, o.to.spawn), fromSecurity = room.id === 'security';
        for (const from of usableFrom(room.id, o)) link(o.id, from, to, (c) => (fromSecurity || low(c) & HATCH ? 1 : 0), { sets: HATCH, leaves: true });
      } else for (const region of usableFrom(room.id, o)) {
        if (o.kind === 'panel') {
          const near = doorsNear(map, o).map((d): Near => {
            const exit = room.objects.find((e) => e.kind === 'exit' && doorSides(d).some((s) => hits(s, footprint(e))));
            return { id: d.id, zone: zoneBit(d.zone!), card: d.card && d.card !== 'wedge' ? ITEM_BITS[d.card] : 0, jump: d.crossRoom && exit?.kind === 'exit' ? spawnRegion(exit.to, exit.spawn) : -1, slot: bit(powered.indexOf(d)) };
          });
          panels.push({ id: o.id, region, scope: PANEL_GROUPS[o.group].reduce((n, z) => n | zoneBit(z), 0), near });
        }
        const act = actOf(o);
        if (act) uses.push({ id: o.id, region, act });
      }
    }
  }
  for (const [i, w] of wedgeDoors.entries()) {
    // Put it in while the door can open; take it back from either side. Taken without power, the door stays as it is.
    const zone = zoneBit(w.door.zone!), here = (i + 2) * bit(WEDGE_AT);
    for (const region of [w.a, w.b]) {
      const side: Dir = w.door.axis === 'h' ? (region === w.a ? 'n' : 's') : region === w.a ? 'w' : 'e';
      uses.push({ id: `wedge in ${w.door.id}`, region, act: (c) => ((low(c) & WEDGE_MASK) >> WEDGE_AT === 1 && (frozenOf(c) & w.slot || doorOpens(w.door, unpack(c), side) === 'yes') ? (low(c) & ~WEDGE_MASK) + here + (frozenOf(c) & ~w.slot) * FROZEN : c) });
      uses.push({ id: `wedge out of ${w.door.id}`, region, act: (c) => ((low(c) & WEDGE_MASK) === here ? (low(c) & ~WEDGE_MASK) + bit(WEDGE_AT) + (low(c) & zone ? frozenOf(c) : frozenOf(c) | w.slot) * FROZEN : c) });
    }
  }

  const regionOf = (room: RoomId, id: string): number => {
    const def = rooms[room], o = def?.objects.find((x) => x.id === id);
    if (!def || !o) return -1;
    if (o.kind === 'lift') return regionAt(room, o.x, o.y + o.h);
    return usableFrom(room, o)[0] ?? -1;
  };
  for (const [n, r] of regions.entries()) if (!r.outside) {
    r.uses = rooms[r.room]!.objects.filter((o) => usableFrom(r.room, o).includes(n)).map((o) => o.id);
    r.name = `${r.room}: ${r.uses.slice(0, 4).join(', ')}`;
  }
  if (regions.length > 31) throw new Error(`Too many regions (${regions.length}) for one number`);
  const zoneCount = new Uint8Array(ALL_ZONES + 1);
  for (let z = 1; z <= ALL_ZONES; z++) zoneCount[z] = zoneCount[z >> 1] + (z & 1);
  return { regions, links, uses, panels, wedgeDoors, lift: regionOf('lift', 'lift'), liftCall: regionOf('lift', 'lift-call'), spawn: spawnRegion, zoneCount };
}
const hits = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Powered doors a running player could go through and still reach this panel before they close. */
function doorsNear(map: RoomMap, panel: { x: number; y: number }): DoorObj[] {
  const far = ((DOOR.autoClose + 0.5) * PLAYER.run) / TILE;
  const gaps = map.room.objects.filter((o) => o.kind === 'door' || o.kind === 'maglock').map(footprint);
  const open = (x: number, y: number) => map.free(x, y) || gaps.some((g) => hits(g, { x, y, w: 1, h: 1 }));
  const dist = new Map<number, number>([[panel.y * map.w + panel.x, 0]]), queue = [[panel.x, panel.y]];
  for (const [x, y] of queue) {
    const d = dist.get(y * map.w + x)!;
    if (d >= far) continue;
    for (const [dx, dy] of Object.values(FRONT)) {
      const j = (y + dy) * map.w + x + dx;
      if (!dist.has(j) && open(x + dx, y + dy)) { dist.set(j, d + 1); queue.push([x + dx, y + dy]); }
    }
  }
  return map.room.objects.filter((o): o is DoorObj => o.kind === 'door' && o.zone !== null && doorSides(o).some((s) => dist.has(s.y * map.w + s.x)));
}

/** What using an object does to the packed state. Returns the same number when nothing changes. */
function actOf(o: RoomObject): Act | null {
  const set = (add: number, need = 0): Act => (c) => ((low(c) & need) === need && (low(c) & add) !== add ? c + (add & ~low(c)) : c);
  switch (o.kind) {
    case 'pickup':
      if (o.item === 'bolts') return null;
      return o.item === 'wedge' ? (c) => (low(c) & WEDGE_MASK ? c : c + bit(WEDGE_AT)) : set(ITEM_BITS[o.item]);
    case 'log': return o.log === 'log03' ? set(CODE) : null;
    case 'terminal': return set({ laser: LASER, grid: LINKED, pump: PRIMED }[o.terminal], zoneBit(o.zone));
    case 'switch': {
      const need = o.zone ? zoneBit(o.zone) : 0;
      if (o.action === 'crane') return set(CRANE, need);
      if (o.action === 'reactor') return (c) => {
        const all = need | zoneBit('cold') | PRIMED;
        return (low(c) & all) === all && !(low(c) & RESTARTED) ? low(c) | RESTARTED | ALL_ZONES : c;
      };
      if (o.action === 'liftCall') return null;
      const v = VALVES[Number(o.action.slice(5)) - 1];
      return (c) => {
        if (low(c) & (PRIMED | v)) return c;
        // Once primed, which wheels were turned no longer matters.
        return ((low(c) | v) & VALVE_MASK) === VALVE_MASK ? c - (low(c) & VALVE_MASK) + PRIMED : c + v;
      };
    }
    default: return null;
  }
}

// ---------------------------------------------------------------- search

export interface SolveOptions {
  /** Ids of doors, ducts, items and so on the player never uses. */
  without?: string[];
  /** Extra condition on passing a gate, for proving one way at a time. */
  onlyIf?: (id: string, v: View) => boolean;
  /** Stop as soon as this is true. Only steps the player can count on are used: no guessed codes, no racing a closing door. */
  until?: (v: View) => boolean;
  /** Start somewhere else. */
  from?: { room: RoomId; spawn: string; zones?: ZoneId[]; items?: ItemId[]; flags?: Flag[]; logs?: string[] };
}
/** A readable look at one state. */
export interface View { room: RoomId; /** Ids of the objects in reach of this area. */ uses: string[]; zones: ZoneId[]; items: ItemId[]; flags: Flag[]; logs: string[]; wedged: string | null; frozen: number }
export interface Result {
  /** Combinations of power, items and progress, and of those with a place. */
  configs: number; states: number;
  regions: string[];
  /** The state that met `until`, with the steps that led there. */
  found: { view: View; steps: string[] } | null;
  /** States with no way to a working panel (or, once the reactor runs, to the lift). */
  noPanel: View[];
  /** States with no way to finish. With rooms missing, finishing means leaving for one of them. */
  noEnding: View[];
}

export function solve(rooms: Rooms, opts: SolveOptions = {}): Result {
  const site = buildSite(rooms), { regions, wedgeDoors, zoneCount } = site;
  const skip = new Set(opts.without);
  const links = site.links.filter((l) => !skip.has(l.id)), uses = site.uses.filter((u) => !skip.has(u.id)), panels = site.panels.filter((p) => !skip.has(p.id));
  const outsideMask = regions.reduce((n, r, i) => (r.outside ? n | bit(i) : n), 0);
  const panelMask = panels.reduce((n, p) => n | bit(p.region), 0);
  const linkFrom = regions.map((_, r) => links.filter((l) => l.from === r)), useAt = regions.map((_, r) => uses.filter((u) => u.region === r)), panelAt = regions.map((_, r) => panels.filter((p) => p.region === r));

  const view = (c: number, region: number): View => {
    const b = low(c), w = (b & WEDGE_MASK) >> WEDGE_AT;
    return {
      room: regions[region].room, uses: regions[region].uses, zones: ZONE_IDS.filter((_, i) => b & bit(i)),
      items: [...(Object.entries(ITEM_BITS) as [ItemId, number][]).filter(([, v]) => b & v).map(([k]) => k), ...(w === 1 ? ['wedge' as const] : [])],
      flags: [...FLAG_BITS.filter(([, v]) => b & v).map(([k]) => k), ...VALVES.flatMap((v, i) => (b & v ? [`valve${i + 1}` as Flag] : []))],
      logs: b & CODE ? ['log03'] : [], wedged: w >= 2 ? wedgeDoors[w - 2].door.id : null, frozen: frozenOf(c),
    };
  };

  // Every config found, with a bit for each region the player can be in, and how it was first reached.
  const index = new Map<number, number>(), configs: number[] = [], reach: number[] = [], done: number[] = [];
  const cameFrom: number[] = [], cameBy: string[] = [];
  const queue: number[] = [];
  let found: Result['found'] = null;
  const visit = (c: number, region: number, from: number, by: string) => {
    let i = index.get(c);
    if (i === undefined) {
      i = configs.length;
      index.set(c, i); configs.push(c); reach.push(0); done.push(0); cameFrom.push(from); cameBy.push(by);
    }
    if (reach[i] & bit(region)) return;
    if (reach[i] === done[i]) queue.push(i);
    reach[i] |= bit(region);
    if (!found && opts.until?.(view(c, region))) {
      const steps = [by];
      for (let k = from; k >= 0; k = cameFrom[k]) steps.push(cameBy[k]);
      found = { view: view(c, region), steps: steps.reverse() };
    }
  };

  const zoneSets = (feeds: number) => Array.from({ length: ALL_ZONES + 1 }, (_, z) => z).filter((z) => zoneCount[z] <= feeds);
  const three = zoneSets(FEEDS_LINKED), four = zoneSets(FEEDS_LINKED + 1), single = zoneSets(FEEDS_UNLINKED);
  type Panel = Site['panels'][number];
  const works = (c: number, p: Panel) => !(low(c) & RESTARTED) && (p.scope !== 0 || (low(c) & LINKED) !== 0);
  /** Every zone setting this panel allows from here. */
  const settings = (c: number, p: Panel): number[] => {
    if (low(c) & LINKED) return low(c) & FUSE ? four : three;
    const others = low(c) & ALL_ZONES & ~p.scope;
    return single.filter((z) => (z & ~p.scope) === 0).map((z) => others | z);
  };
  /** Doors left open without power stay open until their zone comes back. */
  const doorZones = new Map(Object.values(rooms).map((room) => [room.id, room.objects.filter((o): o is DoorObj => o.kind === 'door' && o.zone !== null).map((o) => zoneBit(o.zone!))]));
  const stillOpen = (c: number, zones: number, p: Panel): number => {
    let keep = 0;
    if (frozenOf(c)) doorZones.get(regions[p.region].room)!.forEach((z, k) => { if (frozenOf(c) & bit(k) && !(zones & z)) keep |= bit(k); });
    return keep;
  };
  const after = (c: number, z: number, p: Panel): number => (low(c) & ~ALL_ZONES) + z + stillOpen(c, z, p) * FROZEN;
  // Once the grid is linked the outcome of a panel does not depend on the zones before it, so each set of items and flags is
  // expanded once per panel instead of once per zone setting.
  const hub = (c: number, r: number): number => ((low(c) & ~ALL_ZONES) + frozenOf(c) * FROZEN) * 32 + r;
  const expanded = new Set<string>();
  const first = (c: number, r: number, tag: string): boolean => {
    if (!(low(c) & LINKED)) return true;
    const key = `${hub(c, r)} ${tag}`;
    if (expanded.has(key)) return false;
    expanded.add(key);
    return true;
  };

  const f = opts.from;
  let startConfig = ZONE_IDS.reduce((n, z) => ((f?.zones ? f.zones.includes(z) : START_ZONES[z]) ? n | zoneBit(z) : n), 0);
  for (const i of f?.items ?? []) startConfig |= i === 'wedge' ? bit(WEDGE_AT) : ITEM_BITS[i];
  for (const [k, v] of FLAG_BITS) if (f?.flags?.includes(k)) startConfig |= v;
  if (f?.logs?.includes('log03')) startConfig |= CODE;
  if (startConfig & RESTARTED) startConfig |= ALL_ZONES;
  visit(startConfig, site.spawn(f?.room ?? 'lab', f?.spawn ?? 'start'), -1, 'start');

  while (queue.length && !found) {
    const i = queue.pop()!, c = configs[i];
    while (reach[i] !== done[i] && !found) {
      const left = reach[i] & ~done[i], r = 31 - Math.clz32(left & -left);
      done[i] |= bit(r);
      for (const l of linkFrom[r]) {
        const open = l.state(c);
        if (!open || (open === 2 && opts.until) || (opts.onlyIf && !opts.onlyIf(l.id, view(c, r)))) continue;
        visit((l.leaves ? low(c) : c) + (l.sets & ~low(c)), l.to, i, l.id);
      }
      for (const u of useAt[r]) { const n = u.act(c); if (n !== c) visit(n, r, i, u.id); }
      for (const p of panelAt[r]) {
        if (!works(c, p)) continue;
        if (first(c, r, p.id)) for (const z of settings(c, p)) visit(after(c, z, p), r, i, p.id);
        if (!opts.until) for (const d of p.near) {
          if (skip.has(d.id) || !(low(c) & d.zone) || (d.card && !(low(c) & d.card)) || !first(c, r, d.id)) continue;
          for (const z of settings(c, p)) if (!(z & d.zone)) visit(d.jump >= 0 ? (low(c) & ~ALL_ZONES) + z : after(c, z, p) + d.slot * FROZEN, d.jump >= 0 ? d.jump : r, i, `${p.id}, then ${d.id} before it shuts`);
        }
      }
    }
  }

  const states = reach.reduce((n, m) => n + zoneBits(m), 0);
  const result: Result = { configs: configs.length, states, regions: regions.map((r) => r.name), found, noPanel: [], noEnding: [] };
  if (opts.until) return result;

  // ---- work backwards from the goal, using only steps the player can count on
  const canReach = (goal: (c: number) => number): Int32Array => {
    const good = new Int32Array(configs.length), hubGood = new Set<number>();
    for (let changed = true; changed;) {
      changed = false;
      const tried = new Set<number>();
      for (let i = configs.length - 1; i >= 0; i--) {
        if (good[i] === reach[i]) continue;
        const c = configs[i];
        let g = good[i] | (goal(c) & reach[i]);
        for (let again = true; again;) {
          again = false;
          for (let left = reach[i] & ~g; left; left &= left - 1) {
            const r = 31 - Math.clz32(left & -left);
            let ok = false;
            for (const l of linkFrom[r]) {
              if (l.state(c) !== 1) continue;
              const n = (l.leaves ? low(c) : c) + (l.sets & ~low(c));
              if (n === c ? g & bit(l.to) : good[index.get(n)!] & bit(l.to)) { ok = true; break; }
            }
            if (!ok) for (const u of useAt[r]) { const n = u.act(c); if (n !== c && good[index.get(n)!] & bit(r)) { ok = true; break; } }
            if (!ok) for (const p of panelAt[r]) {
              if (!works(c, p)) continue;
              const key = hub(c, r), linked = (low(c) & LINKED) !== 0;
              if (linked && hubGood.has(key)) { ok = true; break; }
              if (linked && tried.has(key)) continue;
              if (settings(c, p).some((z) => good[index.get(after(c, z, p))!] & bit(r))) { ok = true; if (linked) hubGood.add(key); break; }
              if (linked) tried.add(key);
            }
            if (ok) { g |= bit(r); again = true; }
          }
        }
        if (g !== good[i]) { good[i] = g; changed = true; }
      }
    }
    return good;
  };
  const collect = (good: Int32Array, ignore: number): View[] => {
    const out: View[] = [];
    for (let i = 0; i < configs.length && out.length < 20; i++) for (let left = reach[i] & ~good[i] & ~ignore; left; left &= left - 1) out.push(view(configs[i], 31 - Math.clz32(left & -left)));
    return out;
  };
  const atLift = site.lift >= 0 && site.lift === site.liftCall ? bit(site.lift) : 0;
  const ending = (c: number) => (low(c) & RESTARTED ? atLift : 0) | outsideMask;
  result.noEnding = collect(canReach(ending), outsideMask);
  result.noPanel = collect(canReach((c) => (low(c) & RESTARTED ? ending(c) : (low(c) & LINKED ? panelMask : panels.reduce((n, p) => (p.scope ? n | bit(p.region) : n), 0)))), outsideMask);
  return result;
}
const zoneBits = (m: number): number => { let n = 0; for (; m; m &= m - 1) n++; return n; };

/** Objects the player could use through a wall, because a thin one stands between them and another area. */
export function usableThroughWalls(rooms: Rooms): string[] {
  const { regions } = buildSite(rooms), out: string[] = [];
  for (const room of Object.values(rooms)) for (const o of room.objects) {
    if (o.kind === 'door' || o.kind === 'maglock' || o.kind === 'laser' || o.kind === 'container' || o.kind === 'exit' || o.kind === 'debris' || o.kind === 'lift') continue;
    const from = regions.filter((r) => r.room === room.id && r.uses.includes(o.id));
    if (from.length > 1) out.push(`${room.id}: ${o.id} can be used from ${from.length} separate areas (${from.map((r) => r.name).join(' / ')}).`);
  }
  return out;
}
