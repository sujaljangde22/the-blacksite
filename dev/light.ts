// Viewer for light and effects.
// ?page=lit|dark|mixed|cones|rotor|alarm|power|shutter|fx|table, or ?page=room&id=lab with the real simulation.
// &alarm=core forces an alarm in that zone of a real room  &escape=1 quarantine beacons
// &x= &y= camera in tiles  &calm=1 reduced flashing  &freeze=2.5 stop time there  &plain=1 stand-in art  &on=ward,test  &mood=chase  &stay=1 player still
import * as Phaser from 'phaser';
import type { ActorsViewApi, LightFrame, RoomViewApi } from '../src/contracts';
import { CAMERA, ORDERLY, PORTER } from '../src/core/config';
import { RoomGrid } from '../src/core/grid';
import { DEFAULTS, type Settings } from '../src/core/settings';
import { castFan } from '../src/core/sight';
import { newState } from '../src/core/state';
import { TILE, VIEW_H, VIEW_W, type CameraSim, type DroneMood, type DroneSim, type ObjState, type PlayerSim, type RoomDef, type RoomId, type ZoneId } from '../src/core/types';
import { NO_INPUT, World, type PlayerInput } from '../src/core/world';
import { ZONE_IDS } from '../src/content/zones';
import { PALETTE, type ColorName } from '../src/art/palette';
import { Fx } from '../src/render/Fx';
import { LightView } from '../src/render/LightView';
import { lit, NAMES, STEPS, TINTS } from '../src/render/colormap';

const q = new URLSearchParams(location.search);
const page = q.get('page') ?? 'mixed';
const num = (k: string, d: number): number => Number(q.get(k) ?? d);
const settings: Settings = { ...structuredClone(DEFAULTS), reducedFlash: q.has('calm') };

// ---------------------------------------------------------------- test room
function testRoom(): RoomDef {
  const grid = [
    '############################################',
    '############################################',
    '############################################',
    '##_________________####...................##',
    '##_________________####...................##',
    '##_________________####...................##',
    '##_________________####...................##',
    '##_________________####...................##',
    '##_________________####...................##',
    '##_______###____________........###.......##',
    '##_______###____________........###.......##',
    '##_______###_______####.........###.......##',
    '##_________________####...................##',
    '##_________________####...................##',
    '##_________________####...................##',
    '#########,,#################,,##############',
    '#########,,#################,,##############',
    '#########,,#################,,##############',
    '##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##',
    '############################################',
    '############################################',
  ];
  const rotor = page === 'rotor';
  return {
    id: 'lab', name: 'Light test', grid, spawns: {}, objects: [],
    zones: [{ zone: 'ward', x: 0, y: 0, w: 21, h: 16 }, { zone: 'test', x: 21, y: 0, w: 23, h: 16 }],
    decor: [
      { key: 'cabinet', x: 3, y: 3 }, { key: 'pillar', x: 6, y: 6 }, { key: 'pillar', x: 14, y: 6 }, { key: 'pillar', x: 14, y: 11 },
      { key: 'shelf', x: 26, y: 6 }, { key: 'shelf', x: 36, y: 6 }, { key: 'pillar', x: 27, y: 12 }, { key: 'desk', x: 11, y: 5 },
      ...(rotor ? [{ key: 'coreVessel' as const, x: 29, y: 6 }] : []),
    ],
    drones: [], cameras: [],
    lights: rotor
      ? [{ x: 31.5, y: 8.5, r: 13, zone: 'test', tint: 'teal', rotor: { blades: 3, speed: 0.5 } }, { x: 5, y: 8, r: 5, zone: 'ward', tint: 'cold' }]
      : [
        { x: 5, y: 6, r: 6, zone: 'ward', tint: 'cold' }, { x: 13, y: 5, r: 6, zone: 'ward', tint: 'cold' }, { x: 5, y: 12, r: 5, zone: 'ward', tint: 'cold', flicker: true }, { x: 16, y: 12, r: 5, zone: 'ward', tint: 'white' },
        { x: 26, y: 5, r: 6, zone: 'test', tint: 'white' }, { x: 36, y: 5, r: 6, zone: 'test', tint: 'cold' }, { x: 30, y: 12, r: 6, zone: 'test', tint: 'warm' }, { x: 38, y: 12, r: 5, zone: 'test', tint: 'teal' },
        { x: 9, y: 19, r: 4, zone: null, tint: 'red', power: 0.5 }, { x: 28, y: 19, r: 4, zone: null, tint: 'warm', power: 0.5 },
      ],
  };
}

// ---------------------------------------------------------------- stand-in art, used until the real art loads
class Paint {
  readonly cv = document.createElement('canvas');
  readonly g: CanvasRenderingContext2D;
  constructor(w: number, h: number) { this.cv.width = w; this.cv.height = h; this.g = this.cv.getContext('2d')!; }
  box(c: ColorName, x: number, y: number, w: number, h: number): this { this.g.fillStyle = `#${PALETTE[c].toString(16).padStart(6, '0')}`; this.g.fillRect(x, y, w, h); return this; }
}
function plainRoom(scene: Phaser.Scene, room: RoomDef, grid: RoomGrid): void {
  const p = new Paint(grid.w * TILE, grid.h * TILE);
  for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) {
    const c = room.grid[y][x], X = x * TILE, Y = y * TILE;
    if (c === '#') {
      const low = room.grid[y + 1]?.[x], lower = room.grid[y + 2]?.[x];
      const face = low !== undefined && low !== '#' ? 1 : lower !== undefined && lower !== '#' ? 2 : 0;
      if (!face) { p.box('coal', X, Y, 16, 16); continue; }
      p.box('steel', X, Y, 16, 16).box('slate', X + 15, Y, 1, 16);
      if (face === 2) p.box('mist', X, Y, 16, 1).box('haze', X, Y + 1, 16, 2); else p.box('slate', X, Y + 12, 16, 4).box('navy', X, Y + 15, 16, 1);
    } else {
      p.box(c === '_' ? 'steel' : c === ',' ? 'iron1' : 'slate', X, Y, 16, 16).box(c === '_' ? 'slate' : 'navy', X, Y + 15, 16, 1).box(c === '_' ? 'slate' : 'navy', X + 15, Y, 1, 16);
      if ((x * 7 + y * 13) % 5 === 0) p.box(c === '_' ? 'haze' : 'steel', X + 3, Y + 4, 2, 1);
    }
  }
  scene.textures.addCanvas('plain', p.cv);
  scene.add.image(0, 0, 'plain').setOrigin(0);
  for (const d of room.decor) {
    const big = d.key === 'coreVessel', w = big ? 96 : d.key === 'shelf' ? 64 : d.key === 'cabinet' || d.key === 'desk' ? 32 : 16, h = big ? 96 : d.key === 'desk' ? 18 : 30;
    const key = `plain-${d.key}`;
    if (!scene.textures.exists(key)) {
      const s = new Paint(w, h);
      s.box('iron1', 0, 0, w, h).box('iron3', 0, 0, w, 2).box('iron2', 1, 2, w - 2, 5).box('iron0', 0, h - 2, w, 2);
      if (big) for (let i = 0; i < 6; i++) s.box('glow', 6 + i * 16, 30, 4, 40);
      scene.textures.addCanvas(key, s.cv);
    }
    const base = (d.y + (big ? 6 : 1)) * TILE;
    scene.add.image(d.x * TILE, base, key).setOrigin(0, 1).setDepth(10 + base);
  }
}
class PlainActors implements ActorsViewApi {
  private readonly made = new Map<string, Phaser.GameObjects.Image>();
  constructor(private readonly scene: Phaser.Scene) {
    if (scene.textures.exists('p-man')) return;
    const man = new Paint(16, 24);
    man.box('moss1', 4, 9, 8, 8).box('moss2', 4, 9, 8, 2).box('skin2', 5, 2, 6, 6).box('amber0', 5, 1, 6, 3).box('navy', 5, 17, 2, 6).box('navy', 9, 17, 2, 6).box('bone', 7, 11, 2, 3);
    scene.textures.addCanvas('p-man', man.cv);
    const bot = new Paint(18, 14);
    bot.box('iron2', 2, 3, 14, 8).box('bone', 3, 2, 12, 3).box('iron1', 4, 10, 10, 3).box('ink', 5, 6, 8, 3).box('glow', 8, 7, 3, 1);
    scene.textures.addCanvas('p-bot', bot.cv);
  }
  private at(id: string, key: string, x: number, y: number, lift: number): void {
    let s = this.made.get(id);
    if (!s) { s = this.scene.add.image(0, 0, key).setOrigin(0.5, 1); this.made.set(id, s); }
    s.setPosition(Math.round(x), Math.round(y - lift)).setDepth(10 + y);
  }
  update(f: { player: PlayerSim; drones: DroneSim[]; cameras: CameraSim[] }): void {
    this.at('me', 'p-man', f.player.x, f.player.y + 2, 0);
    for (const d of f.drones) this.at(d.id, 'p-bot', d.x, d.y, 8 * d.awake);
  }
  destroy(): void { for (const s of this.made.values()) s.destroy(); }
}

// ---------------------------------------------------------------- scene
const mods = {
  room: import.meta.glob<{ RoomView: new (s: Phaser.Scene, r: RoomDef) => RoomViewApi }>('../src/entities/RoomView.ts'),
  tiles: import.meta.glob<{ bakeEnvironment(s: Phaser.Scene): void }>('../src/art/tiles.ts'),
  actors: import.meta.glob<{ ActorsView: new (s: Phaser.Scene, r: RoomDef) => ActorsViewApi }>('../src/entities/actors.ts'),
  art: import.meta.glob<Record<string, unknown>>('../src/art/actors.ts'),
  rooms: import.meta.glob<Record<string, unknown>>(['../src/content/rooms/*.ts', '!../src/content/rooms/index.ts']),
};
const first = async <T>(m: Record<string, () => Promise<T>>): Promise<T | null> => {
  const f = Object.values(m)[0];
  try { return f ? await f() : null; } catch (e) { console.warn('stand-in used:', String(e)); return null; }
};
async function rooms(): Promise<Record<string, RoomDef>> {
  const out: Record<string, RoomDef> = {};
  for (const f of Object.values(mods.rooms)) {
    try { for (const v of Object.values(await f())) if (v && typeof v === 'object' && 'grid' in v) out[(v as RoomDef).id] = v as RoomDef; } catch (e) { console.warn(String(e)); }
  }
  return out;
}

class Dev extends Phaser.Scene {
  private room!: RoomDef;
  private grid!: RoomGrid;
  private world: World | null = null;
  private light!: LightView;
  private fx!: Fx;
  private view: RoomViewApi | null = null;
  private actors!: ActorsViewApi;
  private t = num('t', 0);
  private seen: Partial<Record<ZoneId, boolean>> = {};
  private since = Object.fromEntries(ZONE_IDS.map((z) => [z, 99])) as Record<ZoneId, number>;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private times: number[] = [];
  private fxTimes: number[] = [];
  private beat = 0;
  constructor() { super('dev'); }

  init(d: { room: RoomDef; all: Record<string, RoomDef> }): void {
    this.room = d.room;
    if (page === 'room') {
      const s = newState();
      if (q.has('on')) for (const z of ZONE_IDS) s.zones[z] = q.get('on')!.split(',').includes(z);
      this.world = new World(d.all as Record<RoomId, RoomDef>, { fresh: s }, { relaxed: false });
      this.world.enter(d.room.id, q.get('spawn') ?? Object.keys(d.room.spawns)[0]);
      if (q.has('px')) { this.world.player.x = (num('px', 0) + 0.5) * TILE; this.world.player.y = (num('py', 0) + 0.5) * TILE; }
    }
  }
  create(): void {
    this.grid = this.world?.grid ?? new RoomGrid(this.room);
    const plain = q.has('plain');
    if (loaded.view && loaded.tiles && !plain) {
      try { loaded.tiles.bakeEnvironment(this); this.view = new loaded.view.RoomView(this, this.room); } catch (e) { console.warn('stand-in room:', String(e)); }
    }
    if (!this.view) plainRoom(this, this.room, this.grid);
    else if (page !== 'room' && q.has('boxes')) plainRoom(this, { ...this.room }, this.grid);
    this.actors = new PlainActors(this);
    if (loaded.actors && !plain) try { const real = new loaded.actors.ActorsView(this, this.room); this.actors.destroy(); this.actors = real; } catch (e) { console.warn('stand-in actors:', String(e)); }
    this.light = new LightView(this, this.room, settings);
    this.fx = new Fx(this, this.room, settings);
    Object.assign(window, { fx: this.fx, light: this.light, world: this.world, scene: this });
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,SHIFT,E,ONE,TWO') as Record<string, Phaser.Input.Keyboard.Key>;
    this.cameras.main.setBackgroundColor(PALETTE.ink);
    if (page === 'shutter') void this.shutterLoop();
  }
  private async shutterLoop(): Promise<void> {
    for (;;) {
      await new Promise((r) => setTimeout(r, 500));
      await this.fx.shutter(true, 260);
      await new Promise((r) => setTimeout(r, num('hold', 400)));
      await this.fx.shutter(false, 320);
    }
  }

  private zones(t: number): Record<ZoneId, boolean> {
    const z = Object.fromEntries(ZONE_IDS.map((k) => [k, false])) as Record<ZoneId, boolean>;
    z.ward = page !== 'dark' && page !== 'rotor'; z.test = page !== 'dark' && page !== 'mixed' && page !== 'fx';
    if (page === 'cones') z.test = false;
    if (page === 'power') { const on = t % 5 < 3; z.ward = on; z.test = !on; }
    if (q.has('on')) for (const k of ZONE_IDS) z[k] = q.get('on')!.split(',').includes(k);
    return z;
  }
  private drones(t: number, player: PlayerSim): DroneSim[] {
    const make = (id: string, type: 'orderly' | 'porter', x: number, y: number, facing: number, mood: DroneMood, awake = 1): DroneSim => {
      const s = type === 'orderly' ? ORDERLY : PORTER, arc = (s.fov * Math.PI) / 180;
      return {
        id, type, x, y, facing, mood, awareness: 0, awake, speed: 0,
        cone: awake < 1 ? [] : castFan(this.grid, x, y, facing, arc, s.lit), coneDark: awake < 1 ? [] : castFan(this.grid, x, y, facing, arc, s.dark),
      };
    };
    const forced = q.get('mood') as DroneMood | null;
    if (page === 'cones') return [
      make('a', 'orderly', 5 * TILE, 9 * TILE, Math.sin(t * 0.7) * 0.3, forced ?? 'patrol'), make('b', 'orderly', 17 * TILE, 4.5 * TILE, 2.5 + Math.sin(t) * 0.2, forced ?? 'suspicious'), make('c', 'orderly', 13 * TILE, 13.5 * TILE, 3.5 + Math.sin(t * 0.8) * 0.2, forced ?? 'chase'),
      make('d', 'orderly', 24.5 * TILE, 9 * TILE, -0.5 + Math.sin(t * 0.7) * 0.2, forced ?? 'patrol'), make('e', 'porter', 40 * TILE, 13 * TILE, 3.3, forced ?? 'search'), make('f', 'orderly', 40 * TILE, 5 * TILE, 2.6, forced ?? 'chase'),
    ];
    if (page === 'dark') return [make('p', 'porter', 12 * TILE + Math.sin(t * 0.4) * 40, 8 * TILE, Math.cos(t * 0.4) > 0 ? 0.2 : 2.9, forced ?? 'patrol')];
    if (page === 'alarm') return [make('a', 'orderly', 12 * TILE, 8 * TILE, Math.atan2(player.y - 8 * TILE, player.x - 12 * TILE), 'chase'), make('b', 'orderly', 34 * TILE, 7.6 * TILE, 2.7, 'chase')];
    if (page === 'lit' || page === 'mixed') {
      const k = (t * 0.12) % 1, x = (4 + 11 * (k < 0.5 ? k * 2 : 2 - k * 2)) * TILE;
      return [make('o', 'orderly', x, 8.4 * TILE, k < 0.5 ? 0 : Math.PI, forced ?? 'patrol'), make('p', 'porter', 27 * TILE, 10 * TILE, 0.2 + Math.sin(t * 0.5) * 0.5, forced ?? 'patrol'), make('z', 'orderly', 38 * TILE, 10 * TILE, 0, 'patrol', page === 'mixed' ? 0 : 1)];
    }
    if (page === 'power') return [make('o', 'orderly', 12 * TILE, 8 * TILE, 0.4, 'patrol', t % 5 < 3 ? Math.min(1, (t % 5) / 3) : 0)];
    return [];
  }

  override update(_time: number, delta: number): void {
    let dt = Math.min(0.05, delta / 1000);
    const stop = q.has('freeze') ? num('freeze', 1) : Infinity;
    if (this.t + dt > stop) dt = Math.max(0, stop - this.t);
    this.t += dt;
    const t = this.t, w = this.world, k = this.keys;
    let player: PlayerSim, frame: LightFrame;
    if (w) {
      const input: PlayerInput = { ...NO_INPUT, mx: Number(k.D.isDown) - Number(k.A.isDown), my: Number(k.S.isDown) - Number(k.W.isDown), run: k.SHIFT.isDown, use: Phaser.Input.Keyboard.JustDown(k.E) };
      w.step(input, dt);
      for (const e of w.drain()) {
        if (e.type === 'noise') this.fx.noiseRing(e.x, e.y, e.r, e.source !== 'step');
        if (e.type === 'mood') this.fx.moodMark(e.x, e.y, e.mood);
      }
      player = w.player;
      if (w.over) w.over = null;
      if (q.has('alarm')) w.alarm = { zone: q.get('alarm') as ZoneId, left: 9 };
      frame = { time: w.time, dt, zones: w.state.zones, since: w.since, grid: w.grid, gridVersion: w.grid.version, player, drones: w.drones, cameras: w.cameras, alarm: w.alarm?.zone ?? null, escape: q.has('escape') || w.state.escape !== null, pulse: 0.5 + 0.5 * Math.sin(t * 0.9) };
    } else {
      const zones = this.zones(t);
      for (const z of ZONE_IDS) { if (this.seen[z] !== undefined && this.seen[z] !== zones[z]) this.since[z] = 0; else this.since[z] += dt; this.seen[z] = zones[z]; }
      const a = q.has('stay') ? 0 : t * 0.5, home = page === 'rotor' ? [25, 13] : page === 'alarm' ? [6, 12] : [10, 7.6];
      const x = num('px', home[0] + Math.sin(a) * 5) * TILE, y = num('py', home[1] + Math.cos(a) * 1.2) * TILE;
      player = { x, y, dir: Math.cos(a) > 0 ? 'e' : 'w', move: q.has('stay') ? 'idle' : 'walk', act: null, hiddenIn: null, light: 0.5, lit: true, noise: 0, aim: null };
      const drones = this.drones(t, player), arc = (CAMERA.fov * Math.PI) / 180, face = Math.PI / 2 + Math.sin(t * 0.6) * 0.6;
      const cams: CameraSim[] = page === 'cones' || page === 'lit' ? [{ id: 'cam', x: 9.5 * TILE, y: 3 * TILE + 1, facing: face, on: true, seeing: false, awareness: 0, cone: castFan(this.grid, 9.5 * TILE, 3 * TILE + 1, face, arc, CAMERA.lit), coneDark: castFan(this.grid, 9.5 * TILE, 3 * TILE + 1, face, arc, CAMERA.dark) }] : [];
      frame = { time: t, dt, zones, since: this.since, grid: this.grid, gridVersion: 1, player, drones, cameras: cams, alarm: page === 'alarm' ? 'ward' : null, escape: q.has('escape'), pulse: 0.5 + 0.5 * Math.sin(t * 0.9) };
      this.demo(t, player);
    }
    const cam = this.cameras.main;
    const cx = q.has('x') ? num('x', 0) * TILE : player.x - VIEW_W / 2, cy = q.has('y') ? num('y', 0) * TILE : player.y - VIEW_H / 2;
    cam.setScroll(Math.max(0, Math.min(this.grid.w * TILE - VIEW_W, cx)), Math.max(0, Math.min(this.grid.h * TILE - VIEW_H, cy)));
    this.view?.update({ time: t, dt, zones: frame.zones, obj: (id): ObjState => (w ? w.objState(id) : { open: 0, powered: true, active: false, used: false, locked: false, occupied: false, focus: false }) });
    this.actors.update({ time: t, dt, player, drones: frame.drones, cameras: frame.cameras, bolts: [] });
    const t0 = performance.now();
    this.light.update(frame);
    const t1 = performance.now();
    this.fx.update(t, dt, player, frame.zones);
    const t2 = performance.now();
    if (this.times.length < 300) {
      this.times.push(this.light.last + t1 - t0); this.fxTimes.push(t2 - t1);
      if (this.times.length === 300) {
        const sum = (a: number[]): string => { const s = [...a].sort((x, y) => x - y); return `mean ${(s.reduce((x, y) => x + y, 0) / s.length).toFixed(2)} median ${s[150].toFixed(2)} p95 ${s[285].toFixed(2)} max ${s[299].toFixed(2)}`; };
        console.log(`light ms: ${sum(this.times)} | fx ms: ${sum(this.fxTimes)}`);
      }
    }
  }
  private demo(t: number, p: PlayerSim): void {
    if (page !== 'fx' && page !== 'alarm' && page !== 'dark') return;
    const n = Math.floor(t / 1.6);
    if (n === this.beat && t > 0.1) return;
    this.beat = n;
    if (page === 'dark') { this.fx.noiseRing(p.x, p.y, 2 * TILE, false); return; }
    if (page === 'alarm') { this.fx.moodMark(12 * TILE, 8 * TILE, 'chase'); this.fx.shake(2, 200); return; }
    const m: DroneMood[] = ['suspicious', 'search', 'chase', 'return'];
    this.fx.noiseRing(p.x, p.y, 2 * TILE, false);
    this.fx.noiseRing(17 * TILE, 11 * TILE, 5 * TILE, true);
    this.fx.sparks(4 * TILE, 5 * TILE); this.fx.sparks(26 * TILE, 8 * TILE);
    this.fx.dust(8 * TILE, 13 * TILE, 8); this.fx.dust(17 * TILE, 11 * TILE, 5);
    this.fx.steam(13 * TILE, 4 * TILE); this.fx.steam(3 * TILE, 12 * TILE);
    m.forEach((mood, i) => this.fx.moodMark((5 + i * 2.5) * TILE, 10 * TILE, mood));
    if (n % 3 === 2) this.fx.shake(3, 350);
  }
}

/** The whole colour table: each block is one kind of light, rows are steps, columns are palette colours. */
class Table extends Phaser.Scene {
  constructor() { super('table'); }
  create(): void {
    const s = 7, g = this.add.graphics();
    TINTS.forEach((t, ti) => {
      const X = 4 + (ti % 2) * 238, Y = 4 + Math.floor(ti / 2) * 66;
      for (let k = 0; k < STEPS; k++) NAMES.forEach((n, i) => g.fillStyle(PALETTE[lit(n, t, k)]).fillRect(X + i * s, Y + 10 + k * 9, s, 9));
      NAMES.forEach((n, i) => g.fillStyle(PALETTE[n]).fillRect(X + i * s, Y, s, 8));
    });
  }
}

const found = page === 'table' ? {} : await rooms();
const loaded = page === 'table' ? { view: null, tiles: null, actors: null } : { view: await first(mods.room), tiles: await first(mods.tiles), actors: await first(mods.actors) };
const room = page === 'room' ? found[q.get('id') ?? 'lab'] : testRoom();
if (!room) console.error('No such room yet:', q.get('id'), 'have', Object.keys(found).join(' '));
new Phaser.Game({
  type: Phaser.WEBGL, parent: 'game', width: VIEW_W, height: VIEW_H, zoom: 3, backgroundColor: '#05070a',
  pixelArt: true, roundPixels: true, banner: false, audio: { noAudio: true }, scene: [],
  callbacks: { postBoot: (g) => { if (page === 'table') g.scene.add('table', Table, true); else if (room) g.scene.add('dev', Dev, true, { room, all: found }); } },
});
