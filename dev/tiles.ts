// Viewer for environment art. ?page=sample|room|decor|objects  &id=lab  &x= &y= (camera, in tiles)  &z= (camera zoom)  &dark=1
import * as Phaser from 'phaser';
import type { ObjState, RoomDef, RoomId, ZoneId } from '../src/core/types';
import { TILE, VIEW_H, VIEW_W } from '../src/core/types';
import { bakeEnvironment } from '../src/art/tiles';
import { RoomView } from '../src/entities/RoomView';
import { emptyRoom, sampleRoom } from './tiles-rooms';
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
    const cam = this.cameras.main, z = num('z', 1);
    cam.setZoom(z).setOrigin(0, 0).setScroll(num('x', 0) * TILE, num('y', 0) * TILE);
    if (q.has('dark')) this.add.rectangle(0, 0, 4000, 4000, 0x3a5368).setOrigin(0).setDepth(5000).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const step = 32, k = e.key;
      cam.scrollX += k === 'ArrowRight' ? step : k === 'ArrowLeft' ? -step : 0;
      cam.scrollY += k === 'ArrowDown' ? step : k === 'ArrowUp' ? -step : 0;
    });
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
    const s: ObjState = { open: loop ? Math.max(0, Math.min(1, 0.5 - 0.8 * Math.cos(t))) : open ? Number(open[1]) / 100 : num('open', 0), powered: on, active: on, used: false, locked: false, occupied: false, focus: false };
    if (oid.includes(':')) Object.assign(s, { powered: f.includes('p'), active: f.includes('a'), used: f.includes('u'), locked: f.includes('l'), occupied: f.includes('h'), focus: f.includes('f') });
    return s;
  }
}

const room = await load();
new Phaser.Game({
  type: Phaser.WEBGL, parent: 'game', width: VIEW_W, height: VIEW_H, zoom: 3, backgroundColor: '#05070a',
  pixelArt: true, roundPixels: true, banner: false, audio: { noAudio: true },
  scene: [],
  callbacks: { postBoot: (g) => { g.scene.add('viewer', Viewer, true, { room }); } },
});
