// Everything about light in one room: fixtures, darkness, the player's small circle of sight, detection cones and
// alarm beacons. Shapes and brightness come from core/sight.ts, so what is drawn is what the simulation uses.
import Phaser from 'phaser';
import type { LightFrame, LightViewApi } from '../contracts';
import { FOG } from '../core/config';
import type { Settings } from '../core/settings';
import { ACTOR_TEX } from '../art/actors';
import { DECOR_SPRITES } from '../art/decor';
import { castFan, type SightGrid } from '../core/sight';
import { DECOR, TILE, type DroneMood, type LightDef, type RoomDef, type ZoneId } from '../core/types';
import { colormapPixels, NAMES, TABLE_ROWS } from './colormap';
import { LightBuffer, MARGIN, type Lamp, type Shape } from './LightBuffer';
import { LightPipeline } from './LightPipeline';
import { SurfaceMap } from './surface';

type Tex = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;

const FULL = Math.PI * 2;
// Even light, each in the middle of its step so large areas stay clean and undithered.
/** Everywhere in a powered zone. Stays below the point where the player counts as lit. */
const ROOM_GLOW = 0.25;
const DARK_GLOW = 0.03;
const HALL_GLOW = 0.11;
/** Seconds for the freezing fog to roll in and to thin out. Past an open door it reaches this many tiles. */
const FOG_IN = 5, FOG_OUT = 3.5, FOG_SPILL = [1, 0.8, 0.6, 0.45];
const EYES = { radius: 3 * TILE, power: 0.24 };

interface Fixture {
  def: LightDef;
  index: number;
  x: number; y: number; r: number;
  /** Seconds after power arrives before this one strikes. */
  delay: number;
  seed: number;
  /** Also carries a red alarm beacon. */
  beacon: boolean;
  /** Also carries an amber quarantine beacon. */
  amber: boolean;
  ring: number[];
}
interface Span { zone: ZoneId | null; x: number; y: number; w: number; h: number }

const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const MOOD: Record<DroneMood, number> = { patrol: 0, return: 0, suspicious: 1, search: 1, chase: 2 };
/** Scan pattern per mood: pixels between bands, bands per second, share of the spacing that is bright. */
const SCAN: Record<DroneMood, [number, number, number]> = {
  patrol: [0, 0, 0], return: [0, 0, 0], suspicious: [18, 0.8, 0.22], search: [18, 1.5, 0.35], chase: [9, 3.6, 0.45],
};

export class LightView implements LightViewApi {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly renderer: Phaser.Renderer.WebGL.WebGLRenderer;
  private readonly buffer: LightBuffer;
  private readonly pipeline: LightPipeline;
  private readonly surface: SurfaceMap;
  private readonly surfaceTex: Tex;
  private readonly tableTex: Tex;
  /** Where fog may lie, one pixel per tile. Only in a room that has any. */
  private readonly fogTex: Tex | null;
  /** Its pixels. Kept, because Phaser uploads this same array again after a lost picture. */
  private readonly fogData: Uint8Array;
  private fog = -1;
  private readonly fixtures: Fixture[];
  private readonly spans: Span[] = [];
  private frame: LightFrame | null = null;
  private version = -1;
  private gridSeen: SightGrid | null = null;
  private body: Phaser.GameObjects.Image | null = null;
  /** Processor time spent drawing light in the last frame, in milliseconds. */
  last = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly room: RoomDef, private readonly settings: Settings) {
    this.camera = scene.cameras.main;
    this.renderer = scene.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const gl = this.renderer.gl;
    this.buffer = LightBuffer.for(this.renderer);
    this.surface = new SurfaceMap(room);
    const tex = (data: Uint8Array, w: number, h: number): Tex =>
      this.renderer.createTexture2D(0, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, data, w, h, false, true, false);
    this.surfaceTex = tex(this.surface.data, this.surface.w, this.surface.h);
    this.tableTex = tex(colormapPixels(), NAMES.length, TABLE_ROWS);

    const foggy = room.zones.some((z) => z.zone === FOG.zone);
    this.fogData = new Uint8Array(room.grid.length * room.grid[0].length * 4);
    this.fogTex = foggy ? tex(this.fogData, room.grid[0].length, room.grid.length) : null;

    this.renderer.pipelines.addPostPipeline(LightPipeline.KEY, LightPipeline);
    this.camera.setPostPipeline(LightPipeline.KEY);
    const got = this.camera.getPostPipeline(LightPipeline.KEY);
    this.pipeline = (Array.isArray(got) ? got[got.length - 1] : got) as LightPipeline;
    Object.assign(this.pipeline, {
      light: this.buffer.light, cones: this.buffer.cones, surface: this.surfaceTex, table: this.tableTex, fogMap: this.fogTex,
      roomW: this.surface.w, roomH: this.surface.h,
    });

    this.fixtures = this.placeFixtures();
    this.findSpans();
    this.camera.on(Phaser.Cameras.Scene2D.Events.PRE_RENDER, this.draw, this);
  }

  private placeFixtures(): Fixture[] {
    const counts = new Map<ZoneId | null, number>();
    // Beacons keep their distance, or their beams cross into a pattern. A rotating lamp always has one.
    const beacons: LightDef[] = [];
    for (const l of [...this.room.lights].sort((a, z) => Number(!!z.rotor) - Number(!!a.rotor))) {
      if (l.zone && !beacons.some((b) => b.zone === l.zone && Math.hypot(b.x - l.x, b.y - l.y) < 11)) beacons.push(l);
    }
    // Lamps strike outwards from the first in the list, never quite evenly.
    return this.room.lights.map((def, index) => {
      const n = counts.get(def.zone) ?? 0;
      counts.set(def.zone, n + 1);
      return {
        def, index, x: (def.x + 0.5) * TILE, y: (def.y + 0.5) * TILE, r: def.r * TILE, ring: [], seed: hash(index + 1), beacon: beacons.includes(def),
        amber: def.zone === null || beacons.filter((b) => b.zone === def.zone).slice(0, 2).includes(def),
        delay: Math.min(1.1, n * 0.13) + hash(index + 40) * 0.09,
      };
    });
  }

  /** Zones as horizontal runs of tiles, first match wins, so the even room light never doubles up. */
  private findSpans(): void {
    const { grid, zones } = this.room;
    let above = new Map<string, Span>();
    for (let y = 0; y < grid.length; y++) {
      const row = new Map<string, Span>();
      let x = 0;
      while (x < grid[0].length) {
        const zone = zones.find((z) => x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h)?.zone ?? null;
        const x0 = x;
        while (x < grid[0].length && (zones.find((z) => x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h)?.zone ?? null) === zone) x++;
        const key = `${zone}:${x0}:${x - x0}`;
        const up = above.get(key);
        if (up) { up.h++; row.set(key, up); } else { const s = { zone, x: x0, y, w: x - x0, h: 1 }; this.spans.push(s); row.set(key, s); }
      }
      above = row;
    }
  }

  update(f: LightFrame): void {
    this.frame = f;
    if (f.gridVersion !== this.version || f.grid !== this.gridSeen) {
      this.version = f.gridVersion; this.gridSeen = f.grid;
      for (const l of this.fixtures) l.ring = castFan(this.through(f.grid, l), l.x, l.y, 0, FULL, l.r);
      this.uploadSurface(f.grid);
      this.uploadFog(f.grid);
    }
    if (this.fogTex) {
      const on = f.zones[FOG.zone], since = f.since[FOG.zone] ?? 99;
      // On arrival it is already there, unless the power has only just changed.
      if (this.fog < 0) this.fog = on ? Math.min(1, since / FOG_IN) : Math.max(0, 1 - since / FOG_OUT);
      else this.fog = Math.max(0, Math.min(1, this.fog + (on ? f.dt / FOG_IN : -f.dt / FOG_OUT)));
      Object.assign(this.pipeline, { fog: this.fog, drift: f.time, eyeX: f.player.x, eyeY: f.player.y });
    }
  }
  private through(g: SightGrid, l: Fixture): SightGrid {
    if (!l.def.rotor) return g;
    // A rotating lamp sits inside the core vessel and shines out through its slots. World.build() makes the same exception.
    const cores = this.room.decor.filter((d) => d.key === 'coreVessel'), size = DECOR.coreVessel;
    return { w: g.w, h: g.h, opaque: (x, y) => g.opaque(x, y) && !cores.some((c) => x >= c.x && y >= c.y && x < c.x + size.w && y < c.y + size.h) };
  }
  /** Fog fills its zone, stops at walls and closed doors, and creeps a little way out through open ones. */
  private uploadFog(g: SightGrid): void {
    if (!this.fogTex) return;
    const cols = this.room.grid[0].length, rows = this.room.grid.length, out = this.fogData.fill(0);
    let edge: number[] = [];
    for (const s of this.spans) if (s.zone === FOG.zone) {
      for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) if (!g.opaque(x, y)) edge.push(y * cols + x);
    }
    for (const share of FOG_SPILL) {
      const next: number[] = [];
      for (const i of edge) {
        if (out[i * 4]) continue;
        out[i * 4] = share * 255;
        const x = i % cols, y = Math.floor(i / cols);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (!g.opaque(nx, ny) && !out[(ny * cols + nx) * 4]) next.push(ny * cols + nx);
      }
      edge = next;
    }
    // Furniture stands up out of the fog, so its picture must not be fogged like the floor it hides.
    for (const d of this.room.decor) {
      const def = DECOR[d.key], sprites = DECOR_SPRITES[d.key];
      if (def.layer !== 'stand' || !def.solid || !sprites?.length) continue;
      const foot = d.y + def.h, height = def.h * TILE - Math.min(...sprites.map((s) => s.dy));
      for (let y = Math.max(0, Math.floor(foot - height / TILE)); y < foot; y++) for (let x = d.x; x < d.x + def.w; x++) {
        const o = (y * cols + x) * 4;
        // Whatever stands further forward is the one you see.
        if (out[o + 1] && y + out[o + 1] >= foot) continue;
        out[o + 1] = foot - y; out[o + 2] = Math.min(255, height);
      }
    }
    this.upload(this.fogTex, cols, 0, rows, out);
  }
  private uploadSurface(g: SightGrid): void {
    const rows = this.surface.refresh(g), bytes = this.surface.w * 4;
    if (rows) this.upload(this.surfaceTex, this.surface.w, rows.y0, rows.y1, this.surface.data.subarray(rows.y0 * bytes, rows.y1 * bytes));
  }
  /** Replaces the pixel rows y0 to y1 of a texture. */
  private upload(tex: Tex, w: number, y0: number, y1: number, data: Uint8Array): void {
    if (!tex.webGLTexture) return;
    const gl = this.renderer.gl;
    gl.activeTexture(gl.TEXTURE0);
    const before = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    gl.bindTexture(gl.TEXTURE_2D, tex.webGLTexture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, w, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.bindTexture(gl.TEXTURE_2D, before);
  }

  /** The player's picture, found by its texture. Without one (a menu, a test page) nothing is lifted. */
  private findBody(): Phaser.GameObjects.Image | null {
    if (!this.body?.scene) {
      const mine = (o: Phaser.GameObjects.GameObject): boolean => {
        const key = (o as Phaser.GameObjects.Image).texture?.key;
        return key === ACTOR_TEX.player || key === ACTOR_TEX.playerDark;
      };
      this.body = (this.scene.children.list.find(mine) as Phaser.GameObjects.Image | undefined) ?? null;
    }
    return this.body?.visible ? this.body : null;
  }

  /** 0..1+ how strongly a fixture burns right now. */
  private burn(l: Fixture, f: LightFrame): number {
    const zone = l.def.zone;
    const calm = this.settings.reducedFlash;
    let v = (l.def.power ?? 1) * (1 + (f.pulse - 0.5) * 0.07);
    if (zone !== null) {
      const t = f.since[zone] ?? 99;
      if (f.zones[zone]) {
        const s = t - l.delay;
        if (s < 0) return 0;
        if (calm) v *= Math.min(1, s / 0.5);
        else if (s < 0.55) v *= s < 0.05 ? 0.9 : s < 0.14 ? 0 : s < 0.2 ? 0.55 : s < 0.3 ? 0.05 : s < 0.38 ? 1.15 : s < 0.43 ? 0.45 : 1.08;
      } else {
        const s = t - l.seed * 0.1;
        if (s < 0) return v;
        if (s > 0.22) return 0;
        return v * (s < 0.05 ? 0.55 : s < 0.09 ? 0.75 : 0.28 * (1 - s / 0.22));
      }
    }
    if (l.def.flicker) {
      const slot = Math.floor(f.time * (calm ? 0.7 : 11)), roll = hash(slot * 7.3 + l.index * 13.7);
      const bad = hash(Math.floor(f.time * 0.55) + l.index * 3.1) > 0.45;
      if (bad && roll > 0.55) v *= calm ? 0.9 : 0.5 + roll * 0.35; // brief and shallow: the simulation counts this lamp as steady
    }
    if (f.escape && zone !== null) {
      // The restarted plant strains the supply: the zone lights sag a little, each in its own time.
      if (calm) v *= 0.97 + 0.03 * Math.sin(f.time * 0.9 + l.seed * 9);
      else if (hash(Math.floor(f.time * 0.8 + l.seed * 5) * 3.7 + l.index) > 0.5 && hash(Math.floor(f.time * 9) * 5.1 + l.index * 17.3) > 0.55) v *= 0.84;
    }
    return v;
  }

  private draw(): void {
    const f = this.frame;
    if (!f || this.renderer.contextLost) return;
    const began = performance.now();
    const cam = this.camera, p = this.pipeline, b = this.buffer;
    p.originX = Math.floor(cam.scrollX) - MARGIN; p.originY = Math.floor(cam.scrollY) - MARGIN;
    p.body = this.findBody(); p.alarm = f.alarm !== null;
    const x0 = p.originX, y0 = p.originY, x1 = x0 + cam.width + MARGIN * 2, y1 = y0 + cam.height + MARGIN * 2;
    const seen = (x: number, y: number, r: number): boolean => x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1;

    b.reset();
    const lamps: [Shape, Lamp][] = [];
    const lamp = (o: Partial<Lamp> & { x: number; y: number; r: number }): Lamp =>
      ({ power: [0, 0, 0, 0], teal: 0, glow: 0, amber: 0, blades: 0, phase: 0, duty: 0.5, between: 0.1, flat: false, ...o });

    // Even light per zone. It follows the fixtures, so a zone fills up as they come on.
    const share = new Map<ZoneId, [number, number]>();
    const burning = this.fixtures.map((l) => {
      const v = this.burn(l, f);
      if (l.def.zone) { const s = share.get(l.def.zone) ?? [0, 0]; s[0] += Math.min(1, v / (l.def.power ?? 1)); s[1]++; share.set(l.def.zone, s); }
      return v;
    });
    for (const s of this.spans) {
      if (s.x * TILE > x1 || (s.x + s.w) * TILE < x0 || s.y * TILE > y1 || (s.y + s.h) * TILE < y0) continue;
      const z = s.zone;
      let cold = z === null ? HALL_GLOW : DARK_GLOW, red = 0;
      if (z !== null) {
        const n = share.get(z);
        const on = n ? n[0] / n[1] : f.zones[z] ? 1 : 0;
        cold += (ROOM_GLOW - DARK_GLOW) * Math.min(1, on);
        if (f.alarm === z) red = this.settings.reducedFlash ? 0.19 + 0.04 * Math.sin(f.time * 1.6) : 0.1 + 0.1 * Math.max(0, Math.sin(f.time * 5.2));
      }
      lamps.push([b.rect(s.x * TILE, s.y * TILE, s.w * TILE, s.h * TILE), lamp({ x: 0, y: 0, r: 0, power: [cold, 0, 0, red] })]);
    }

    this.fixtures.forEach((l, i) => {
      if (!seen(l.x, l.y, l.r)) return;
      const v = burning[i], alarmed = l.beacon && l.def.zone === f.alarm && !this.settings.reducedFlash;
      // In a zone with an alarm the beacon is red instead.
      const amber = f.escape && l.amber && (f.alarm === null || l.def.zone !== f.alarm);
      if (v <= 0.01 && !alarmed && !amber) return;
      const shape = b.ring(l.x, l.y, l.ring);
      if (v > 0.01) {
        const t = l.def.tint, rotor = l.def.rotor;
        lamps.push([shape, lamp({
          x: l.x, y: l.y, r: l.r,
          power: [t === 'cold' ? v : 0, t === 'white' ? v : 0, t === 'warm' ? v : 0, t === 'red' ? v : 0], teal: t === 'teal' ? v : 0,
          blades: rotor?.blades ?? 0, phase: rotor ? (f.time * rotor.speed) % FULL : 0,
        })]);
      }
      if (alarmed) {
        lamps.push([shape, lamp({ x: l.x, y: l.y, r: l.r, power: [0, 0, 0, 0.85], blades: 2, phase: (f.time * 3.4) % FULL, duty: 0.3, between: 0.12 })]);
      }
      if (amber) {
        lamps.push([shape, lamp(this.settings.reducedFlash
          ? { x: l.x, y: l.y, r: l.r, amber: 0.4 + 0.1 * Math.sin(f.time * 1.2 + l.seed * 6) }
          : { x: l.x, y: l.y, r: l.r, amber: 1, blades: 2, phase: (f.time * 1.5 + l.seed * FULL) % FULL, duty: 0.2, between: 0 })]);
      }
    });

    const me = f.player;
    lamps.push([b.ring(me.x, me.y, castFan(f.grid, me.x, me.y, 0, FULL, EYES.radius)), lamp({ x: me.x, y: me.y, r: EYES.radius, glow: EYES.power, flat: true })]);
    for (const d of f.drones) {
      if (d.awake <= 0 || !seen(d.x, d.y, 26)) continue;
      const strike = d.awake < 1 ? (hash(Math.floor(f.time * 14)) > 0.5 ? d.awake : d.awake * 0.4) : 1;
      lamps.push([b.ring(d.x, d.y, castFan(f.grid, d.x, d.y, 0, FULL, 26, 15)), lamp({ x: d.x, y: d.y, r: 26, glow: 0.3 * strike, flat: true })]);
    }

    interface Cone { outer: Shape; inner: Shape; x: number; y: number; mood: DroneMood }
    const cones: Cone[] = [];
    const addCone = (cone: number[], dark: number[], mood: DroneMood): void => {
      if (cone.length < 6 || !seen(cone[0], cone[1], 130)) return;
      cones.push({ outer: b.fan(cone), inner: b.fan(dark), x: cone[0], y: cone[1], mood });
    };
    for (const d of f.drones) addCone(d.cone, d.coneDark, d.mood);
    for (const c of f.cameras) if (c.on) addCone(c.cone, c.coneDark, c.awareness >= 1 ? 'chase' : c.seeing || c.awareness > 0.35 ? 'suspicious' : 'patrol');
    cones.sort((a, z) => MOOD[a.mood] - MOOD[z.mood]);

    b.begin(p.originX, p.originY);
    for (const [shape, l] of lamps) b.drawLamp(shape, l);
    if (cones.length > 0) {
      b.beginCones();
      for (const inner of [false, true]) for (const c of cones) {
        const [gap, speed, width] = SCAN[c.mood];
        b.drawCone(inner ? c.inner : c.outer, c.x, c.y, MOOD[c.mood], inner, gap, (f.time * speed) % 1, width);
      }
    }
    b.end();
    this.last = performance.now() - began;
  }

  destroy(): void {
    this.camera.off(Phaser.Cameras.Scene2D.Events.PRE_RENDER, this.draw, this);
    // The camera may already be gone when the whole scene shuts down.
    if (this.camera.postPipelines?.includes(this.pipeline)) this.camera.removePostPipeline(this.pipeline);
    this.renderer.deleteTexture(this.surfaceTex);
    this.renderer.deleteTexture(this.tableTex);
    if (this.fogTex) this.renderer.deleteTexture(this.fogTex);
    this.frame = null; this.body = null; this.pipeline.body = null;
  }
}
