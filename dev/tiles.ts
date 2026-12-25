// Viewer for environment art. ?page=sample|room|decor|objects  &id=lab  &x= &y= (camera, in tiles)  &z= (camera zoom)  &dark=1
import * as Phaser from 'phaser';
import type { ObjState, RoomDef, RoomId, RoomObject, ZoneId } from '../src/core/types';
import { TILE, VIEW_H, VIEW_W } from '../src/core/types';
import { bakeEnvironment } from '../src/art/tiles';
import { RoomMap } from '../src/art/env-map';
import { RoomView } from '../src/entities/RoomView';
import { DECOR } from '../src/core/types';
import type { DecorKey } from '../src/core/types';
import { DECOR_SPRITES } from '../src/art/decor';
import { ENV } from '../src/art/tiles';

const q = new URLSearchParams(location.search);
const page = q.get('page') ?? 'sample', id = (q.get('id') ?? 'lab') as RoomId;
const num = (k: string, d: number): number => Number(q.get(k) ?? d);
const rooms = import.meta.glob<Record<string, unknown>>('../src/content/rooms/*.ts');

async function load(): Promise<RoomDef> {
  if (page === 'sample') return sampleRoom(id);
  if (page === 'decor') return emptyRoom(id);
  if (page === 'objects') return objectRoom(id);
  const file = rooms[`../src/content/rooms/${id}.ts`];
  if (!file) throw new Error(`No room file for ${id}`);
  const found = Object.values(await file()).find((v): v is RoomDef => !!v && typeof v === 'object' && 'grid' in v);
  if (!found) throw new Error(`No RoomDef exported from ${id}.ts`);
  return found;
}

class Viewer extends Phaser.Scene {
  private view!: RoomView;
  private room!: RoomDef;
  constructor() { super('viewer'); }
  init(d: { room: RoomDef }): void { this.room = d.room; }
  create(): void {
    const t0 = performance.now();
    bakeEnvironment(this);
    const t1 = performance.now();
    this.view = new RoomView(this, this.room);
    console.log(`sprites ${Math.round(t1 - t0)} ms, room ${Math.round(performance.now() - t1)} ms`);
    if (page === 'decor') this.catalogue();
    if (q.has('check')) this.covered();
    const cam = this.cameras.main, z = num('z', 1);
    cam.setZoom(z).setOrigin(0, 0).setScroll(num('x', 0) * TILE, num('y', 0) * TILE);
    if (q.has('dark')) this.add.rectangle(0, 0, 4000, 4000, 0x3a5368).setOrigin(0).setDepth(5000).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const step = 32, k = e.key;
      cam.scrollX += k === 'ArrowRight' ? step : k === 'ArrowLeft' ? -step : 0;
      cam.scrollY += k === 'ArrowDown' ? step : k === 'ArrowUp' ? -step : 0;
    });
  }
  /** ?check=1 lists wall pieces that something else hides, with how much of each is covered. */
  private covered(): void {
    type B = { x: number; y: number; w: number; h: number; name: string };
    const inner = this.view as unknown as { objects: { id: string; view: { box: B } }[] }, front: B[] = inner.objects.map((o) => ({ ...o.view.box, name: o.id })), wall: B[] = [];
    for (const d of this.room.decor) {
      const def = DECOR[d.key], s = DECOR_SPRITES[d.key]?.[0];
      if (!s || def.layer === 'floor') continue;
      const b = { x: d.x * TILE + s.dx, y: d.y * TILE + s.dy, w: s.w, h: s.h, name: `${d.key} ${d.x},${d.y}` };
      (def.layer === 'wall' ? wall : front).push(b);
    }
    const map = new RoomMap(this.room);
    const cover = (w: B): [number, Set<string>] => {
      const by = new Set<string>(); let n = 0;
      for (let y = w.y; y < w.y + w.h; y++) for (let x = w.x; x < w.x + w.w; x++) {
        const o = [...front, ...wall].find((c) => c.name !== w.name && x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);
        if (o) { n++; by.add(o.name); }
      }
      return [Math.round(100 * n / (w.w * w.h)), by];
    };
    for (const w of wall) {
      const [pc, by] = cover(w), [key, at] = w.name.split(' '), [tx, ty] = at.split(',').map(Number), def = DECOR[key as DecorKey];
      const free = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].find((d) => {
        for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) if (!map.isFace(tx + d + i, ty + j)) return false;
        return cover({ ...w, x: w.x + d * TILE })[0] === 0 && map.zoneAt(tx + d, ty + def.h + 1) === map.zoneAt(tx, ty + def.h + 1);
      });
      if (pc > (w.name.startsWith('wallSign') ? 3 : 22)) console.log(`COVERED ${this.room.id} ${w.name} ${pc}% by ${[...by].join(' + ')}  ->  ${free ? `x ${tx + free}` : 'no room'}`);
    }
  }
  /** Every variant of every piece, laid out in rows. ?only=bed,tank narrows it down. */
  private catalogue(): void {
    const only = q.get('only')?.split(','), off = q.has('off');
    let x = 24, y = 40, row = 0;
    const cells: { name: string; w: number; h: number }[] = [];
    for (const key of Object.keys(DECOR) as DecorKey[]) {
      if (only && !only.includes(key)) continue;
      for (const s of DECOR_SPRITES[key] ?? []) cells.push({ name: !off && s.live.length ? s.live[num('frame', 1) % s.live.length] : s.still, w: s.w, h: s.h });
    }
    let line: Phaser.GameObjects.Image[] = [];
    const flush = (): void => { for (const i of line) i.y = y + row - i.height; line = []; };
    for (const c of cells) {
      if (x + c.w > 470) { flush(); x = 24; y += row + 8; row = 0; }
      line.push(this.add.image(x, y, ENV, c.name).setOrigin(0).setDepth(3000));
      x += c.w + 8; row = Math.max(row, c.h);
    }
    flush();
  }
  override update(time: number, delta: number): void {
    const on = q.get('off') === null, zones = new Proxy({}, { get: () => on }) as Record<ZoneId, boolean>;
    this.view.update({ time: time / 1000, dt: delta / 1000, zones, obj: (oid) => this.state(oid, time / 1000, on) });
  }
  /** Object ids in the test page end in :flags, e.g. "door-3:o50pu". */
  private state(oid: string, t: number, on: boolean): ObjState {
    const f = oid.split(':')[1] ?? '';
    const open = f.match(/o(\d+)/), loop = f.includes('~');
    const s: ObjState = { open: loop ? Math.max(0, Math.min(1, 0.5 - 0.8 * Math.cos(t))) : open ? Number(open[1]) / 100 : num('open', 0), powered: on, active: on, used: q.has('used'), locked: false, occupied: false, focus: false };
    if (oid.includes(':')) Object.assign(s, { powered: f.includes('p'), active: f.includes('a'), used: f.includes('u'), locked: f.includes('l'), occupied: f.includes('h') && (!loop || t % 1 < 0.5), focus: f.includes('f') });
    return s;
  }
}

// ------------------------------------------------------------------ made-up rooms for looking at things

const FLOORS: Record<RoomId, [string, string, string]> = { lab: ['_', '.', ','], storage: ['.', ',', '~'], security: ['.', '_', ':'], reactor: ['.', ':', ','], lift: [',', '.', ':'] };
const ZONE: Record<RoomId, ZoneId> = { lab: 'ward', storage: 'bay', security: 'check', reactor: 'pump', lift: 'lobby' };

/** One screen of architecture with every wall case: alcove, pillar, step, side door, thick and thin walls. */
function sampleRoom(id: RoomId): RoomDef {
  const [a, b, c] = FLOORS[id];
  const grid = [
    '##############################  ',
    '##############################  ',
    '##############################  ',
    '#AAAAAAAAAAAAA###AAAAAAAAAAAA#  ',
    '#AAAAAAAAAAAAA###AAAAAAAAAAAA#  ',
    '#AAAAAAAAAAAAA###AAAAAAAAAAAA#  ',
    '#AAAAAAAAAAAAA###BBBBBBBBBBBB#  ',
    '#AAAAAAAAAAAAAAAABBBBBBBBBBBB#  ',
    '#AAAAAAAAAAAAAAAABBBBBBBBBBBB#  ',
    '#AAAAAAAAAAAAA###BBBB###BBBBB#  ',
    '####AA###########BBBB###BBBBB#  ',
    '####AA###########BBBB###BBBBB#  ',
    '####AA###########BBBBBBBBBBBB#  ',
    '#CCCCCCCCCCCCC###BBBBBBBBBBBB#  ',
    '#CCCCCCCCCCCCC################  ',
    '#CCCCCCCCCCCCC################  ',
    '##############################  ',
    '##############################  ',
  ].map((r) => r.replaceAll('A', a).replaceAll('B', b).replaceAll('C', c));
  return { id, name: id, grid, zones: [{ zone: ZONE[id], x: 0, y: 0, w: 32, h: 18 }], spawns: {}, objects: [], decor: [], drones: [], cameras: [], lights: [] };
}

/** One big plain floor to lay sprites out on. */
function emptyRoom(id: RoomId, w = 30, h = 60): RoomDef {
  const f = FLOORS[id][1], grid = Array.from({ length: h }, (_, y) => (y < 3 || y === h - 1 ? '#'.repeat(w) : `#${f.repeat(w - 2)}#`));
  return { id, name: id, grid, zones: [{ zone: ZONE[id], x: 0, y: 0, w, h }], spawns: {}, objects: [], decor: [], drones: [], cameras: [], lights: [] };
}

/**
 * Every object in every state that matters. The part of an id after ':' sets the state shown by the viewer:
 * o50 open 50%, p powered, a active, u used, l locked, h occupied, f focused, ~ opens and closes for ever.
 */
function objectRoom(id: RoomId): RoomDef {
  const f = FLOORS[id][1], w = 60, h = 44, z = ZONE[id];
  const rows = Array.from({ length: h }, (_, y) => (y < 4 || y === h - 1 || y >= 13 && y < 16 || y >= 25 && y < 28 ? '#'.repeat(w) : `#${f.repeat(w - 2)}#`));
  // Two walls that run away from us, for side doors.
  for (let y = 28; y < h - 1; y++) rows[y] = `${rows[y].slice(0, 9)}##${rows[y].slice(11, 20)}###${rows[y].slice(23)}`;
  const o: RoomObject[] = [];
  let n = 0;
  const id2 = (s: string): string => `${++n}:${s}`;
  const across = (x: number, y: number, s: string, extra: object = {}): void => { o.push({ kind: 'door', id: id2(s), x, y, w: 2, h: 3, axis: 'h', zone: z, ...extra }); };
  ['', 'p', 'po50', 'po100h', 'p~'].forEach((s, i) => across(2 + i * 5, 1, s));
  across(27, 1, 'pl', { card: 'card1' }); across(32, 1, 'p', { card: 'card2' }); across(37, 1, 'pl', { code: 'log03', keypadSide: 's' });
  ['', 'o50', 'o100', '~'].forEach((s, i) => across(42 + i * 4, 1, s, { zone: null }));
  let x = 2;
  const at = (y: number, step: number, make: (x: number) => RoomObject): void => { o.push(make(x)); x += step; void y; };
  for (const s of ['p', '', 'pu', 'pf']) at(5, 3, (q) => ({ kind: 'panel', id: id2(s), x: q, y: 5, group: 'lab' }));
  for (const t of ['laser', 'grid', 'pump'] as const) for (const s of ['', 'pa', 'pu']) at(5, 2, (q) => ({ kind: 'terminal', id: id2(s), x: q, y: 5, terminal: t, zone: z }));
  for (const s of ['', 'pa', 'pu']) at(5, 2, (q) => ({ kind: 'switch', id: id2(s), x: q, y: 5, action: 'crane', zone: z }));
  for (const s of ['p', 'pu']) at(5, 2, (q) => ({ kind: 'switch', id: id2(s), x: q, y: 5, action: 'valve1', zone: null }));
  for (const s of ['', 'p', 'pa', 'pu']) at(5, 3, (q) => ({ kind: 'switch', id: id2(s), x: q, y: 5, action: 'reactor', zone: z }));
  x = 2;
  for (const s of ['', 'p', 'pa', 'pu']) at(10, 2, (q) => ({ kind: 'switch', id: id2(s), x: q, y: 10, action: 'liftCall', zone: z }));
  for (const s of ['', 'p', 'pa']) { at(10, 3, (q) => ({ kind: 'machine', id: id2(s), x: q, y: 9, w: 2, h: 2, zone: z, style: 'centrifuge' })); at(10, 5, (q) => ({ kind: 'machine', id: id2(s), x: q, y: 10, w: 4, h: 1, zone: z, style: 'conveyor' })); at(10, 2, (q) => ({ kind: 'machine', id: id2(s), x: q, y: 10, w: 1, h: 1, zone: z, style: 'printer' })); at(10, 2, (q) => ({ kind: 'machine', id: id2(s), x: q, y: 10, w: 1, h: 1, zone: z, style: 'steam' })); }
  at(10, 2, (q) => ({ kind: 'bin', id: id2(''), x: q, y: 10 }));
  // Second hall: pickups, logs, hiding places, ducts, hatches, rubbish, secret wall
  x = 2;
  for (const item of ['card1', 'card2', 'wedge', 'fuse', 'bolts'] as const) at(17, 2, (q) => ({ kind: 'pickup', id: id2(''), x: q, y: 18, item }));
  for (const s of ['', 'u', 'f']) at(17, 2, (q) => ({ kind: 'log', id: id2(s), x: q, y: 18, log: 'log01' }));
  for (const s of ['', 'h', 'f', 'h~']) at(17, 2, (q) => ({ kind: 'hide', id: id2(s), x: q, y: 17, style: 'locker' }));
  for (const s of ['', 'h', 'f', 'h~']) at(17, 3, (q) => ({ kind: 'hide', id: id2(s), x: q, y: 18, style: 'gurney' }));
  for (const s of ['', 'o100u', 'f']) at(17, 2, (q) => ({ kind: 'hatch', id: id2(s), x: q, y: 18, to: { room: 'lab', spawn: '' } }));
  for (const style of ['glass', 'scrap', 'ice'] as const) at(17, 4, (q) => ({ kind: 'debris', id: id2(''), x: q, y: 18, w: 3, h: 2, style }));
  o.push({ kind: 'duct', id: id2('a'), x: 3, y: 15, to: { room: 'lab', duct: '' }, fanZone: z, face: 's' }, { kind: 'duct', id: id2(''), x: 6, y: 15, to: { room: 'lab', duct: '' }, fanZone: z, face: 's' }, { kind: 'duct', id: id2('f'), x: 0, y: 18, to: { room: 'lab', duct: '' }, fanZone: z, face: 'e' });
  ['', 'o40', 'o100', '~'].forEach((s, i) => o.push({ kind: 'maglock', id: id2(s), x: 24 + i * 5, y: 13, w: 2, h: 3, axis: 'h', zones: [z], insideDir: 'n' }));
  o.push({ kind: 'container', id: id2(''), x: 24, y: 22, w: 4, h: 2 }, { kind: 'container', id: id2('~'), x: 31, y: 22, w: 4, h: 2 }, { kind: 'laser', id: id2('a'), x: 40, y: 28, w: 4, h: 3, axis: 'v', zone: z }, { kind: 'laser', id: id2(''), x: 46, y: 28, w: 4, h: 3, axis: 'v', zone: z }, { kind: 'laser', id: id2('a'), x: 52, y: 32, w: 4, h: 2, axis: 'h', zone: z });
  ['', 'p', 'pu', 'puo50', 'puo100', 'pu~'].forEach((s, i) => o.push({ kind: 'lift', id: id2(s), x: 3 + i * 7, y: 25, w: 4, h: 3 }));
  // Side doors
  const along = (x: number, y: number, w: number, s: string, extra: object = {}): void => { o.push({ kind: 'door', id: id2(s), x, y, w, h: 2, axis: 'v', zone: z, ...extra }); };
  along(9, 31, 2, ''); along(9, 36, 2, 'pl', { card: 'card1' }); along(9, 40, 2, 'po50h', { card: 'card1' });
  along(20, 31, 3, '', { zone: null }); along(20, 36, 3, 'o50', { zone: null }); along(20, 40, 3, 'p~');
  return { id, name: id, grid: rows, zones: [{ zone: z, x: 0, y: 0, w, h }], spawns: {}, objects: o, decor: [], drones: [], cameras: [], lights: [] };
}

const room = await load();
new Phaser.Game({
  type: Phaser.WEBGL, parent: 'game', width: VIEW_W, height: VIEW_H, zoom: 3, backgroundColor: '#05070a',
  pixelArt: true, roundPixels: true, banner: false, audio: { noAudio: true },
  scene: [],
  callbacks: { postBoot: (g) => { g.scene.add('viewer', Viewer, true, { room }); } },
});
