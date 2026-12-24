// Short-lived effects drawn in the world: sound rings, sparks, dust, steam, breath, marks over drones, shake.
// Everything is whole pixels in palette colours; the light pass then decides how visible it is.
import Phaser from 'phaser';
import { DEPTH, type FxApi } from '../contracts';
import { PALETTE, type ColorName } from '../art/palette';
import type { Settings } from '../core/settings';
import { falloff } from '../core/sight';
import { TILE, VIEW_H, VIEW_W, type DroneMood, type LightDef, type PlayerSim, type RoomDef, type ZoneId } from '../core/types';
import { shutterFor, type ShutterScene } from './Shutter';

interface Ring { x: number; y: number; r: number; strong: boolean; t: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; floor: number }
interface Puff { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; t: number; life: number; look: Look; drag: number }
interface Mark { img: Phaser.GameObjects.Image; x: number; y: number; t: number; mood: DroneMood }
interface Mote { x: number; y: number; vx: number; vy: number; seed: number }
type Look = 'steam' | 'dust' | 'breath';

const PUFFS = 'fx-puffs';
const MARKS = 'fx-marks';
const SIZE = 18;
const FRAMES = 7;
const LOOKS: Record<Look, { tones: [ColorName, ColorName, ColorName]; radius: number[]; fill: number[] }> = {
  steam: { tones: ['frost', 'mist', 'haze'], radius: [2, 3.5, 5, 6.2, 7.2, 8, 8.4], fill: [16, 15, 13, 10, 7, 4, 2] },
  dust: { tones: ['iron3', 'iron2', 'iron1'], radius: [2, 3, 3.8, 4.4, 4.8, 5, 5], fill: [16, 14, 11, 8, 6, 3, 1] },
  breath: { tones: ['white', 'frost', 'mist'], radius: [1, 1.8, 2.6, 3.2, 3.6, 4, 4.2], fill: [16, 13, 10, 7, 5, 3, 1] },
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hex = (c: ColorName): string => `#${PALETTE[c].toString(16).padStart(6, '0')}`;

/** Marks over a drone when its mood changes. Each has its own outline, so they read without colour. */
const MARK_ART: Record<'suspicious' | 'search' | 'chase' | 'return', { ink: ColorName; mid: ColorName; rows: string[] }> = {
  suspicious: { ink: 'amber3', mid: 'amber2', rows: ['.#####.', '##...##', '.....##', '....##.', '...##..', '...##..', '.......', '...##..', '...oo..'] },
  search: { ink: 'amber3', mid: 'amber2', rows: ['...........', '...#####...', '.##.....##.', '##..###..##', '#...#o#...#', '##..###..##', '.##.....##.', '...#####...', '...........'] },
  chase: { ink: 'red3', mid: 'red2', rows: ['.....#.....', '....###....', '....###....', '...##.##...', '...##.##...', '..###.###..', '..#######..', '.####.####.', '.ooooooooo.'] },
  return: { ink: 'glow', mid: 'cyan', rows: ['.........', '##.....##', '.##...##.', '..##.##..', '...###...', '.o..#..o.', '..oo.oo..', '....o....', '.........'] },
};

export class Fx implements FxApi {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly dots: Phaser.GameObjects.Graphics;
  private readonly door: ShutterScene;
  private rings: Ring[] = [];
  private bits: Spark[] = [];
  private puffs: Puff[] = [];
  private marks: Mark[] = [];
  private readonly spare: Phaser.GameObjects.Image[] = [];
  private readonly motes: Mote[] = [];
  private jolt = { strength: 0, t: 0, life: 1 };
  private push = { x: 0, y: 0 };
  private breathIn = 0.6;
  private gone = false;

  constructor(private readonly scene: Phaser.Scene, private readonly room: RoomDef, private readonly settings: Settings) {
    this.camera = scene.cameras.main;
    this.bake();
    this.dots = scene.add.graphics().setDepth(DEPTH.fx);
    this.door = shutterFor(scene.game);
    this.door.owners++;
    for (let i = 0; i < 64; i++) this.motes.push({ x: Math.random() * 4096, y: Math.random() * 4096, vx: (Math.random() - 0.5) * 5, vy: -1 - Math.random() * 3, seed: Math.random() * 100 });
    this.camera.on(Phaser.Cameras.Scene2D.Events.PRE_RENDER, this.shift, this);
    this.camera.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.unshift, this);
  }

  private bake(): void {
    const tex = this.scene.textures;
    if (!tex.exists(PUFFS)) {
      const cv = document.createElement('canvas');
      cv.width = SIZE * FRAMES; cv.height = SIZE * 3;
      const g = cv.getContext('2d')!;
      (Object.keys(LOOKS) as Look[]).forEach((k, row) => {
        const { tones, radius, fill } = LOOKS[k];
        for (let f = 0; f < FRAMES; f++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
          const dx = x - SIZE / 2 + 0.5, dy = y - SIZE / 2 + 0.5;
          const lump = 1 + 0.16 * Math.sin(Math.atan2(dy, dx) * 3 + f + row) + 0.1 * Math.sin(Math.atan2(dy, dx) * 5 - f);
          const d = Math.hypot(dx, dy) / (radius[f] * lump);
          if (d > 1 || BAYER[(y & 3) * 4 + (x & 3)] >= fill[f] + (d < 0.5 ? 3 : 0)) continue;
          const shade = dx * 0.5 + dy;
          g.fillStyle = hex(tones[shade < -radius[f] * 0.35 ? 0 : shade < radius[f] * 0.45 ? 1 : 2]);
          g.fillRect(f * SIZE + x, row * SIZE + y, 1, 1);
        }
      });
      const t = tex.addCanvas(PUFFS, cv)!;
      (Object.keys(LOOKS) as Look[]).forEach((k, row) => { for (let f = 0; f < FRAMES; f++) t.add(`${k}${f}`, 0, f * SIZE, row * SIZE, SIZE, SIZE); });
    }
    if (!tex.exists(MARKS)) {
      const names = Object.keys(MARK_ART) as (keyof typeof MARK_ART)[];
      const cv = document.createElement('canvas');
      cv.width = 15 * names.length; cv.height = 13;
      const g = cv.getContext('2d')!;
      names.forEach((n, i) => {
        const { rows, ink, mid } = MARK_ART[n], x0 = i * 15 + Math.floor((15 - rows[0].length) / 2);
        const at = (x: number, y: number): string => rows[y]?.[x] ?? '.';
        for (let y = -1; y <= rows.length; y++) for (let x = -1; x <= rows[0].length; x++) {
          const c = at(x, y);
          if (c !== '.') g.fillStyle = hex(c === 'o' ? mid : ink);
          else if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => at(x + a, y + b) !== '.')) g.fillStyle = hex('ink');
          else continue;
          g.fillRect(x0 + x, 2 + y, 1, 1);
        }
      });
      const t = tex.addCanvas(MARKS, cv)!;
      names.forEach((n, i) => t.add(n, 0, i * 15, 0, 15, 13));
    }
  }

  // ---------------------------------------------------------------- things that happen
  noiseRing(x: number, y: number, r: number, strong: boolean): void { this.rings.push({ x, y, r, strong, t: 0 }); }
  sparks(x: number, y: number): void {
    for (let i = 0; i < 13; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 45 + Math.random() * 95;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: -Math.random() * 0.12, life: 0.25 + Math.random() * 0.4, floor: y + 10 + Math.random() * 10 });
    }
  }
  dust(x: number, y: number, amount: number): void {
    for (let i = 0; i < Math.min(12, amount); i++) {
      const a = Math.random() * Math.PI * 2, v = 8 + Math.random() * 22;
      this.puff('dust', x + Math.cos(a) * 3, y + Math.sin(a) * 2, Math.cos(a) * v, Math.sin(a) * v * 0.45 - 6, 0.4 + Math.random() * 0.4, 3);
    }
  }
  steam(x: number, y: number): void {
    for (let i = 0; i < 7; i++) this.puff('steam', x + (Math.random() - 0.5) * 4, y, (Math.random() - 0.5) * 10 + 4, -26 - Math.random() * 16, 0.9 + Math.random() * 0.6, 0.8, -i * 0.09);
  }
  moodMark(x: number, y: number, mood: DroneMood): void {
    const kind = mood === 'patrol' ? 'return' : mood;
    const img = this.take(MARKS, kind).setDepth(DEPTH.fx + 2);
    this.marks.push({ img, x, y, t: 0, mood: kind });
  }
  shake(strength: number, ms: number): void {
    if (!this.settings.shake || strength <= 0) return;
    if (strength >= this.jolt.strength * (1 - this.jolt.t / this.jolt.life)) this.jolt = { strength: Math.min(6, strength), t: 0, life: ms / 1000 };
  }
  shutter(close: boolean, ms: number): Promise<void> { return this.door.run(close, ms); }

  // ---------------------------------------------------------------- frame
  update(time: number, dt: number, player: PlayerSim, zones: Record<ZoneId, boolean>): void {
    const g = this.dots.clear();
    this.jolt.t = Math.min(this.jolt.life, this.jolt.t + dt);
    this.breathe(dt, player);
    this.drawMotes(g, time, zones);
    this.drawRings(g, dt);
    this.drawSparks(g, dt);
    this.movePuffs(dt);
    this.moveMarks(dt);
  }

  private breathe(dt: number, p: PlayerSim): void {
    const tx = p.x / TILE, ty = p.y / TILE;
    const zone = this.room.zones.find((z) => tx >= z.x && ty >= z.y && tx < z.x + z.w && ty < z.y + z.h)?.zone;
    if (zone !== 'cold' || p.act === 'crawl' || p.hiddenIn) { this.breathIn = 0.5; return; }
    this.breathIn -= dt;
    if (this.breathIn > 0) return;
    this.breathIn = p.move === 'run' ? 0.75 : p.move === 'walk' ? 1.5 : 2.2;
    const side = p.dir === 'e' ? 1 : p.dir === 'w' ? -1 : 0;
    for (let i = 0; i < 3; i++) this.puff('breath', p.x + side * 5, p.y - 15, side * (12 + i * 5) + (Math.random() - 0.5) * 5, (p.dir === 's' ? 2 : -4) - Math.random() * 5, 0.7 + i * 0.15, 2, -i * 0.07);
  }

  /** Lit air has dust in it. A mote is only drawn where a burning lamp reaches it. */
  private drawMotes(g: Phaser.GameObjects.Graphics, time: number, zones: Record<ZoneId, boolean>): void {
    const W = VIEW_W + 32, H = VIEW_H + 32, cx = this.camera.scrollX - 16, cy = this.camera.scrollY - 16;
    const lamps = this.room.lights.filter((l) => (l.zone === null || zones[l.zone]) && l.tint !== 'red'
      && Math.abs((l.x + 0.5) * TILE - cx - W / 2) < W / 2 + l.r * TILE && Math.abs((l.y + 0.5) * TILE - cy - H / 2) < H / 2 + l.r * TILE);
    if (lamps.length === 0) return;
    for (const m of this.motes) {
      const wx = m.x + m.vx * time + Math.sin(time * 0.5 + m.seed) * 6, wy = m.y + m.vy * time + Math.cos(time * 0.37 + m.seed) * 5;
      const x = Math.floor(cx + ((((wx - cx) % W) + W) % W)), y = Math.floor(cy + ((((wy - cy) % H) + H) % H));
      const tile = this.room.grid[Math.floor(y / TILE)]?.[Math.floor(x / TILE)];
      if (tile === undefined || tile === '#' || tile === ' ') continue;
      const b = this.glowAt(lamps, x, y);
      if (b < 0.4 || Math.sin(time * 1.7 + m.seed * 9) < -0.35) continue;
      g.fillStyle(PALETTE[b > 0.62 ? 'frost' : 'mist']).fillRect(x, y, 1, 1);
    }
  }
  private glowAt(lamps: LightDef[], x: number, y: number): number {
    let b = 0;
    for (const l of lamps) b += (l.power ?? 1) * falloff(Math.hypot(x - (l.x + 0.5) * TILE, y - (l.y + 0.5) * TILE) / (l.r * TILE));
    return b;
  }

  /** Runs out to the exact distance the sound carries, stands there a moment, then breaks up. */
  private drawRings(g: Phaser.GameObjects.Graphics, dt: number): void {
    this.rings = this.rings.filter((o) => (o.t += dt) < 0.3 + o.r / 600 + 0.38);
    const cx = this.camera.scrollX, cy = this.camera.scrollY;
    for (const o of this.rings) {
      const grow = 0.16 + o.r / 600, k = Math.min(1, o.t / grow), r = o.r * (1 - (1 - k) ** 2.4);
      const fade = Math.max(0, (o.t - grow - 0.16) / 0.36);
      this.circle(g, o, r, o.strong ? 3 : 1, o.strong ? 6 : 5, fade, cx, cy, o.strong ? 'white' : 'frost');
      if (o.strong && r > 14) this.circle(g, o, r - 4, 1, 6, fade, cx, cy, 'frost');
    }
  }
  private circle(g: Phaser.GameObjects.Graphics, o: Ring, r: number, dash: number, gap: number, fade: number, cx: number, cy: number, c: ColorName): void {
    if (r < 2) return;
    const slots = Math.max(8, Math.round((Math.PI * 2 * r) / gap));
    // A dark copy one pixel lower first, so the ring also shows on pale floors.
    for (const [tone, drop] of [['black', 1], [c, 0]] as const) {
      g.fillStyle(PALETTE[tone]);
      this.dashes(g, o, r, slots, dash, gap, fade, cx, cy, drop);
    }
  }
  private dashes(g: Phaser.GameObjects.Graphics, o: Ring, r: number, slots: number, dash: number, gap: number, fade: number, cx: number, cy: number, drop: number): void {
    for (let i = 0; i < slots; i++) {
      if (fade > 0 && ((i * 7) % 16) / 16 < fade) continue;
      for (let k = 0; k < dash; k++) {
        const a = ((i + k / gap) / slots) * Math.PI * 2, x = Math.floor(o.x + Math.cos(a) * r), y = Math.floor(o.y + Math.sin(a) * r) + drop;
        if (x < cx - 2 || y < cy - 2 || x > cx + VIEW_W + 2 || y > cy + VIEW_H + 2) continue;
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  private drawSparks(g: Phaser.GameObjects.Graphics, dt: number): void {
    this.bits = this.bits.filter((b) => (b.t += dt) < b.life);
    for (const b of this.bits) {
      if (b.t < 0) continue;
      const ox = b.x, oy = b.y;
      b.vy += 330 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > b.floor) { b.y = b.floor; b.vy *= -0.35; b.vx *= 0.5; }
      const k = b.t / b.life;
      g.fillStyle(PALETTE[k < 0.35 ? 'white' : k < 0.7 ? 'glow' : 'cyan']);
      g.fillRect(Math.floor(b.x), Math.floor(b.y), 1, 1);
      if (k < 0.6) g.fillRect(Math.floor((b.x + ox) / 2), Math.floor((b.y + oy) / 2), 1, 1).fillRect(Math.floor(ox), Math.floor(oy), 1, 1);
    }
  }

  private take(texture: string, frame: string): Phaser.GameObjects.Image {
    const img = this.spare.pop() ?? this.scene.add.image(0, 0, texture, frame);
    return img.setTexture(texture, frame).setVisible(false).setDepth(DEPTH.fx + 1);
  }
  private give(img: Phaser.GameObjects.Image): void { img.setVisible(false); this.spare.push(img); }

  private puff(look: Look, x: number, y: number, vx: number, vy: number, life: number, drag: number, wait = 0): void {
    if (this.puffs.length > 70) return;
    this.puffs.push({ img: this.take(PUFFS, `${look}0`), x, y, vx, vy, t: wait, life, look, drag });
  }
  private movePuffs(dt: number): void {
    this.puffs = this.puffs.filter((p) => {
      p.t += dt;
      if (p.t >= p.life) { this.give(p.img); return false; }
      if (p.t < 0) return true;
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow; p.vy *= slow; p.x += p.vx * dt; p.y += p.vy * dt;
      p.img.setFrame(`${p.look}${Math.min(FRAMES - 1, Math.floor((p.t / p.life) * FRAMES))}`).setPosition(Math.round(p.x), Math.round(p.y)).setVisible(true);
      return true;
    });
  }
  private moveMarks(dt: number): void {
    this.marks = this.marks.filter((m) => {
      m.t += dt;
      if (m.t > 1) { this.give(m.img); return false; }
      // Jumps up, overshoots by two pixels, settles, then blinks out.
      const hop = m.t < 0.08 ? 6 * (m.t / 0.08) : m.t < 0.16 ? 8 : m.t < 0.24 ? 7 : 6;
      m.img.setPosition(Math.round(m.x), Math.round(m.y) - 24 - hop).setVisible(m.t < 0.72 || Math.floor(m.t * 16) % 2 === 0);
      return true;
    });
  }

  // ---------------------------------------------------------------- shake: moves the whole picture by whole pixels while it is drawn
  private shift(): void {
    const j = this.jolt, left = 1 - j.t / j.life;
    this.push.x = 0; this.push.y = 0;
    if (left > 0 && j.strength > 0) {
      const beat = Math.floor(j.t * 32), size = Math.max(1, Math.round(j.strength * left * left));
      this.push.x = [1, -1, 0, 1, -1, 1, 0, -1][beat % 8] * size;
      this.push.y = [0, 1, -1, -1, 1, 0, 1, -1][beat % 8] * Math.ceil(size / 2);
    }
    this.camera.scrollX += this.push.x; this.camera.scrollY += this.push.y;
  }
  private unshift(): void { this.camera.scrollX -= this.push.x; this.camera.scrollY -= this.push.y; }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    this.camera.off(Phaser.Cameras.Scene2D.Events.PRE_RENDER, this.shift, this);
    this.camera.off(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.unshift, this);
    this.door.owners--;
    this.dots.destroy();
    for (const p of this.puffs) p.img.destroy();
    for (const m of this.marks) m.img.destroy();
    for (const s of this.spare) s.destroy();
  }
}
