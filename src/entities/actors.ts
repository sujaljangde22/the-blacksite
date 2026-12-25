// Draws the player, the drones, the cameras and thrown bolts from what the simulation reports.
import type Phaser from 'phaser';
import {
  ACTOR_TEX, ARM_CX, ARM_CY, ARM_H, ARM_W, BOLT_TURNS, DIRS, DRONE_CX, DRONE_CY, DRONE_H, DRONE_W, FACINGS, PLAYER_ANIMS,
  PLAYER_FEET, PLAYER_H, PUFFS, bakeActors, dishOffset,
  type CamEye, type Eye, type Glyph, type Lean, type PlayerAnim, type ShadowName,
} from '../art/actors';
import { DEPTH, type ActorsFrame, type ActorsViewApi } from '../contracts';
import { TILE, type CameraSim, type Dir, type DroneMood, type DroneSim, type PlayerSim, type RoomDef, type Vec } from '../core/types';

type Img = Phaser.GameObjects.Image;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const facingIndex = (a: number) => ((Math.round((a / (Math.PI * 2)) * FACINGS) % FACINGS) + FACINGS) % FACINGS;
/** Marks and the throwing arc sit above the light so they always read. */
const MARKS = DEPTH.fx + 10;

/** Ground covered by one full cycle, in pixels. Matches how far a planted foot travels in the drawings. */
const STRIDE = { sneak: 18, walk: 24, run: 35 } as const;
const IDLE_BEATS = [0.85, 0.28, 0.75, 0.28];
const IDLE_LENGTH = IDLE_BEATS.reduce((a, b) => a + b, 0);
const HIDE_IN = 0.3, HIDE_OUT = 0.2;

// ================================================================ player

class PlayerView {
  private readonly body: Img;
  private readonly shadow: Img;
  private readonly dots: Img[] = [];
  private readonly cross: Img;
  private last: Vec | null = null;
  /** Place in the step cycle, 0 to 1. Kept between walking, running and sneaking. */
  private phase = 0;
  private idle = 0;
  private stuck = 0;
  private blinkAt = 2;
  private actName: PlayerSim['act'] = null;
  private actTime = 0;
  private aimTime = 0;
  private hide: { from: Vec; to: Vec; dir: Dir; t: number; leaving: boolean } | null = null;
  private hidden: string | null = null;
  private wasRunning = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly room: RoomDef) {
    this.shadow = bit(scene, 'shadow/player', DEPTH.contactShadow);
    this.body = scene.add.image(0, 0, ACTOR_TEX.player, 'idle/s/0').setOrigin(0.5, PLAYER_FEET / PLAYER_H);
    this.cross = bit(scene, 'aim/cross0', MARKS).setVisible(false);
  }

  update(p: PlayerSim, time: number, dt: number): void {
    const from = this.last ?? p;
    let moved = Math.hypot(p.x - from.x, p.y - from.y);
    if (moved > TILE * 1.5) moved = 0;
    this.stuck = moved > 0.05 ? 0 : this.stuck + dt;

    this.trackHiding(p, moved, dt);
    this.last = { x: p.x, y: p.y };
    if (p.act !== this.actName) { this.actName = p.act; this.actTime = 0; } else {
      // The world stops the moment the player is caught, but the fall still has to play.
      this.actTime += p.act === 'caught' ? Math.min(0.05, this.scene.game.loop.delta / 1000) : dt;
    }
    this.aimTime = p.aim ? this.aimTime + dt : 0;

    let x = p.x, y = p.y, dir = p.dir, frame: string, shadow: ShadowName = 'player', visible = true;
    const once = (anim: PlayerAnim, fps: number, start = 0) => `${anim}/${dir}/${clamp(start + Math.floor(this.actTime * fps), 0, PLAYER_ANIMS[anim] - 1)}`;

    if (p.act === 'caught') {
      // Quick enough to reach the last frame before the card cuts in, a quarter of a second after the grab.
      frame = once('caught', 11);
      this.hide = null;
    } else if (this.hide) {
      const h = this.hide, k = clamp(h.t / (h.leaving ? HIDE_OUT : HIDE_IN), 0, 1), into = h.leaving ? 1 - k : k;
      dir = h.dir;
      x = h.from.x + (h.to.x - h.from.x) * ease(into) * 0.6;
      y = h.from.y + (h.to.y - h.from.y) * ease(into) * 0.6;
      frame = `hide/${dir}/${clamp(Math.floor(into * 4), 0, 3)}`;
      if (k >= 1) { visible = !!h.leaving; this.hide = null; }
    } else if (p.hiddenIn) {
      visible = false;
      frame = `hide/${dir}/3`;
    } else if (p.act === 'crawl') {
      dir = this.towardsDuct(p) ?? dir;
      this.phase += moved > 0.05 ? moved / 16 : dt * 1.6;
      frame = `crawl/${dir}/${Math.floor(this.phase * 4) % 4}`;
      if (dir === 'e' || dir === 'w') shadow = 'crawl';
      // Ducts are entered on the spot, so the last stretch into the opening is drawn here.
      const push = clamp(this.actTime / 0.6, 0, 1) * 9;
      x += dir === 'e' ? push : dir === 'w' ? -push : 0;
      y += dir === 's' ? push : dir === 'n' ? -push : 0;
    } else if (p.act === 'throw') {
      // lined up with the simulation: the bolt leaves the hand about a tenth of a second in
      frame = once('throw', 9, 2);
    } else if (p.act === 'use') {
      // reach, then keep working at it until the simulation lets go
      const i = Math.floor(this.actTime * 11);
      frame = `use/${dir}/${i < 3 ? i : 2 + (Math.floor(this.actTime * 6) % 2)}`;
    } else if (p.aim) {
      frame = `throw/${dir}/${this.aimTime < 0.09 ? 0 : 1}`;
    } else if (p.move !== 'idle' && this.stuck < 0.08) {
      const n = PLAYER_ANIMS[p.move];
      this.phase = (this.phase + moved / STRIDE[p.move]) % 1;
      frame = `${p.move}/${dir}/${Math.floor(this.phase * n) % n}`;
      this.idle = 0;
      this.wasRunning = p.move === 'run' ? 0.12 : 0;
    } else {
      // Step off from standing with the feet passing, not from a wide stride.
      this.phase = 0.25;
      this.idle += dt * (this.wasRunning > 0 ? 3 : 1);
      this.wasRunning -= dt;
      let t = this.idle % IDLE_LENGTH, i = 0;
      while (t > IDLE_BEATS[i]) { t -= IDLE_BEATS[i]; i++; }
      if (time > this.blinkAt + 0.11) this.blinkAt = time + 1.8 + Math.random() * 3.4;
      frame = `${time > this.blinkAt ? 'blink' : 'idle'}/${dir}/${i}`;
    }

    const rx = Math.round(x), ry = Math.round(y);
    this.body.setVisible(visible).setTexture(p.lit ? ACTOR_TEX.player : ACTOR_TEX.playerDark, frame).setPosition(rx, ry).setDepth(DEPTH.stand + y);
    this.shadow.setVisible(visible).setFrame(`shadow/${shadow}`).setPosition(rx, ry - 1);
    this.drawAim(p, rx, ry, time);
  }

  /** The player may have been facing anywhere when they knelt down, so take the way in from the nearest duct. */
  private towardsDuct(p: PlayerSim): Dir | null {
    let best: Dir | null = null, near = TILE * 2.5;
    for (const o of this.room.objects) {
      if (o.kind !== 'duct') continue;
      const d = Math.hypot((o.x + 0.5) * TILE - p.x, (o.y + 0.5) * TILE - p.y);
      if (d < near) { near = d; best = ({ n: 's', s: 'n', e: 'w', w: 'e' } as const)[o.face]; }
    }
    return best;
  }

  /** The simulation only says that the player is hidden, so the climb in and out is staged here. */
  private trackHiding(p: PlayerSim, moved: number, dt: number): void {
    // Already in there when the room was drawn, as when waking on the gurney: nothing to act out.
    if (this.last === null) this.hidden = p.hiddenIn;
    if (p.hiddenIn !== this.hidden) {
      const spot = this.room.objects.find((o) => o.id === (p.hiddenIn ?? this.hidden));
      const to = spot ? { x: (spot.x + ('w' in spot ? spot.w : spot.kind === 'hide' && spot.style === 'gurney' ? 2 : 1) / 2) * TILE, y: (spot.y + 1) * TILE - 2 } : { x: p.x, y: p.y };
      const from = p.hiddenIn ? this.last ?? p : p;
      const dx = to.x - from.x, dy = to.y - from.y;
      const near = Math.hypot(dx, dy) < TILE * 2.5;
      const dir: Dir = !near || (Math.abs(dx) < 2 && Math.abs(dy) < 2) ? p.dir : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : dy > 0 ? 's' : 'n';
      this.hide = { from: { x: from.x, y: from.y }, to: near ? to : { x: from.x, y: from.y }, dir, t: 0, leaving: !p.hiddenIn };
      this.hidden = p.hiddenIn;
    } else if (this.hide) {
      this.hide.t += dt;
      if (this.hide.leaving && moved > 0.3) this.hide = null;
    }
  }

  private drawAim(p: PlayerSim, x: number, y: number, time: number): void {
    const aim = p.aim;
    let used = 0;
    if (aim) {
      const x0 = x, y0 = y - 15, dx = aim.x - x0, dy = aim.y - y0, length = Math.hypot(aim.x - x, aim.y - y);
      const rise = 10 + length * 0.22, n = Math.max(3, Math.round(length / 6.5));
      for (let i = 0; i < n; i++) {
        // The dots travel towards the landing point.
        const t = (i + ((time * 2.4) % 1)) / n;
        if (t < 0.14 || t > 0.97) continue;
        const dot = (this.dots[used] ??= bit(this.scene, 'aim/dot', MARKS));
        dot.setVisible(true).setFrame((i + Math.floor(time * 2.4)) % 2 ? 'aim/speck' : 'aim/dot')
          .setPosition(Math.round(x0 + dx * t), Math.round(y0 + dy * t - Math.sin(t * Math.PI) * rise));
        used++;
      }
      this.cross.setFrame(time % 0.5 < 0.25 ? 'aim/cross0' : 'aim/cross1').setPosition(Math.round(aim.x), Math.round(aim.y));
    }
    this.cross.setVisible(!!aim);
    for (let i = used; i < this.dots.length; i++) this.dots[i].setVisible(false);
  }

  destroy(): void { for (const o of [this.body, this.shadow, this.cross, ...this.dots]) o.destroy(); }
}

function bit(scene: Phaser.Scene, frame: string, depth: number): Img {
  return scene.add.image(0, 0, ACTOR_TEX.bits, frame).setDepth(depth);
}

// ================================================================ drones

interface Kind { hover: number; rest: number; arms: boolean; glyphUp: number; sway: number }
const KIND: Record<DroneSim['type'], Kind> = {
  orderly: { hover: 9, rest: 5, arms: true, glyphUp: 17, sway: 1.3 },
  porter: { hover: 5, rest: 4, arms: false, glyphUp: 25, sway: 0.8 },
};
const LANDED: Lean = 6, CHARGE: Lean = 5, LEVEL: Lean = 2;

class DroneView {
  private readonly shadow: Img;
  private readonly body: Img;
  private readonly arms: Img | null;
  private readonly dish: Img | null;
  private readonly glyph: Img;
  private readonly kind: Kind;
  private readonly seed: number;
  private facing = -1;
  private lastAngle: number | null = null;
  private bank = 0;
  private reach = 0;
  private lastAwake: number | null = null;
  private rising = true;
  private mood: DroneMood | null = null;
  private moodTime = 0;
  private blinkAt = 0;
  private dishAngle = 0;
  private puffClock = 0;

  constructor(scene: Phaser.Scene, d: DroneSim, private readonly puffs: Puffs) {
    this.kind = KIND[d.type];
    this.seed = [...d.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) / 100;
    this.shadow = bit(scene, `shadow/${d.type}2`, DEPTH.contactShadow);
    this.arms = this.kind.arms ? bit(scene, 'arms/0/0', 0).setOrigin(ARM_CX / ARM_W, ARM_CY / ARM_H) : null;
    this.body = scene.add.image(0, 0, ACTOR_TEX[d.type], '0/2/round').setOrigin(DRONE_CX / DRONE_W, DRONE_CY / DRONE_H);
    this.dish = d.type === 'porter' ? bit(scene, 'dish/0', 0) : null;
    this.glyph = bit(scene, 'gauge0', MARKS).setVisible(false);
    this.dishAngle = d.facing;
  }

  update(d: DroneSim, time: number, dt: number): void {
    const { kind } = this;
    const awake = clamp(d.awake, 0, 1);
    if (this.lastAwake !== null && Math.abs(awake - this.lastAwake) > 1e-4) this.rising = awake > this.lastAwake;
    this.lastAwake = awake;
    if (d.mood !== this.mood) { this.mood = d.mood; this.moodTime = 0; } else this.moodTime += dt;

    // turning: stay on the current drawing until the angle is clearly past it, so it never flickers
    if (this.facing < 0 || Math.abs(wrap(d.facing - (this.facing / FACINGS) * Math.PI * 2)) > (Math.PI / FACINGS) * 1.25) this.facing = facingIndex(d.facing);
    const turn = this.lastAngle === null || dt <= 0 ? 0 : clamp(wrap(d.facing - this.lastAngle) / dt, -6, 6);
    this.lastAngle = d.facing;
    this.bank += (turn - this.bank) * (1 - Math.exp(-dt * 9));

    // lift: nothing for the first moments, a lurch off the ground, then a settle
    const lift = awake >= 1 ? 1 : this.rising ? ease(clamp((awake - 0.35) / 0.5, 0, 1)) + Math.sin(clamp((awake - 0.7) / 0.3, 0, 1) * Math.PI) * 0.16 : ease(clamp(awake / 0.8, 0, 1));
    const bob = Math.sin(time * 2.1 + this.seed) * kind.sway * clamp(lift, 0, 1);
    const shake = this.rising && awake > 0.3 && awake < 0.5 ? (Math.floor(time * 30) % 2 ? 1 : 0) : 0;
    const x = Math.round(d.x) + shake, ground = Math.round(d.y);
    const y = Math.round(d.y - kind.rest - kind.hover * lift - bob);
    const depth = DEPTH.stand + d.y;

    const lean = lift < 0.12 ? LANDED : this.leanFor(d);
    const eye = this.eyeFor(d, awake, time);
    this.body.setFrame(`${this.facing}/${lean}/${eye}`).setPosition(x, y).setDepth(depth + 0.02);
    this.shadow.setFrame(`shadow/${d.type}${lift < 0.12 ? 0 : lift < 0.75 ? 1 : 2}`).setPosition(Math.round(d.x), ground);

    if (this.arms) {
      const goal = awake < 1 ? 0 : d.mood === 'chase' ? 3 : d.mood === 'suspicious' || d.mood === 'search' ? 1 : 0;
      this.reach += clamp(goal - this.reach, -dt * 9, dt * 9);
      let stage = Math.round(this.reach);
      if (stage === 3 && Math.floor(time * 5 + this.seed) % 3 === 0) stage = 4;
      this.arms.setVisible(lift > 0.3).setFrame(`arms/${this.facing}/${stage}`).setPosition(x, y).setDepth(depth + 0.01);
    }
    if (this.dish) this.turnDish(d, awake, time, dt, x, y, depth);
    if (awake < 1 && awake > 0.02) this.vent(d, lift, dt, y);
    this.mark(d, awake, x, y, time);
  }

  private leanFor(d: DroneSim): Lean {
    if (this.bank < -2.6) return 0;
    if (this.bank < -0.8) return 1;
    if (this.bank > 2.6) return 4;
    if (this.bank > 0.8) return 3;
    return d.mood === 'chase' && d.speed > 20 ? CHARGE : LEVEL;
  }

  private eyeFor(d: DroneSim, awake: number, time: number): Eye {
    if (awake < 1) {
      if (this.rising) {
        if (awake < 0.12) return 'shut';
        if (awake < 0.34) return Math.sin(awake * 170) > 0.55 ? 'dim' : 'shut';
        if (awake < 0.62) return 'dim';
        return awake < 0.78 && Math.sin(awake * 150) > 0 ? 'dim' : 'round';
      }
      return awake > 0.75 ? 'round' : awake > 0.4 ? 'dim' : awake > 0.25 && Math.sin(awake * 170) > 0 ? 'dim' : 'shut';
    }
    switch (d.mood) {
      case 'suspicious': return this.moodTime < 0.08 ? 'shut' : 'slit';
      case 'search': return (['slitL', 'slit', 'slitR', 'slit'] as const)[Math.floor(this.moodTime * 3) % 4];
      case 'chase': return this.moodTime < 0.06 ? 'shut' : Math.floor(this.moodTime * 4) % 2 ? 'hard2' : 'hard';
      default:
        // slow, unhurried blinks
        if (time > this.blinkAt + 0.16) this.blinkAt = time + 2.5 + Math.random() * 4;
        return time > this.blinkAt ? (time < this.blinkAt + 0.04 || time > this.blinkAt + 0.12 ? 'dim' : 'shut') : 'round';
    }
  }

  private turnDish(d: DroneSim, awake: number, time: number, dt: number, x: number, y: number, depth: number): void {
    const t = time + this.seed;
    let goal = d.facing;
    if (awake > 0.5) {
      if (d.mood === 'patrol' || d.mood === 'return') goal += Math.sin(t * 0.9) * 2.2;
      else if (d.mood !== 'chase') goal += [-1.1, 0.7, -0.3, 1.3][Math.floor(t * 1.7) % 4];
    }
    this.dishAngle = wrap(this.dishAngle + clamp(wrap(goal - this.dishAngle), -dt * 7, dt * 7));
    const [ox, oy] = dishOffset(this.facing);
    this.dish!.setFrame(`dish/${facingIndex(this.dishAngle)}`).setPosition(x + Math.round(ox), y + Math.round(oy)).setDepth(depth + 0.03);
  }

  /** Side thrusters cough on the way up and sigh on the way down. */
  private vent(d: DroneSim, lift: number, dt: number, y: number): void {
    if (this.rising ? lift <= 0.02 : lift < 0.05 || lift > 0.7) return;
    this.puffClock -= dt;
    if (this.puffClock > 0) return;
    this.puffClock = 0.09;
    const a = (this.facing / FACINGS) * Math.PI * 2 + Math.PI / 2;
    for (const s of [-1, 1]) {
      const px = d.x + Math.cos(a) * 11 * s, py = Math.max(y + 5, d.y - 3) + Math.sin(a) * 6 * s;
      this.puffs.add(px, py, Math.cos(a) * s * 26 + (Math.random() - 0.5) * 8, Math.sin(a) * s * 14 + 3, d.y);
    }
  }

  private mark(d: DroneSim, awake: number, x: number, y: number, time: number): void {
    let frame: Glyph | null = null;
    const level = (from: number, to: number) => clamp(Math.ceil(((d.awareness - from) / (to - from)) * 4), 0, 4);
    if (awake >= 1) {
      if (d.mood === 'suspicious') frame = `wary${level(0, 1)}`;
      else if (d.mood === 'search') frame = `seek${Math.floor(this.moodTime * 3) % 4}`;
      else if (d.mood === 'chase') frame = `lock${Math.floor(this.moodTime * 4) % 2}`;
      else if (d.awareness > 0.05) frame = `gauge${level(0.05, 0.35)}`;
    }
    this.glyph.setVisible(!!frame);
    if (!frame) return;
    // pops up past its place, then drops into it
    const gauge = frame.startsWith('gauge');
    const t = gauge ? 1 : clamp(this.moodTime / 0.22, 0, 1);
    const hop = t < 1 ? Math.round(Math.sin(t * Math.PI) * 5 - (1 - t) * 5) : 0;
    const float = Math.round(Math.sin(time * 3 + this.seed) * 0.6);
    this.glyph.setFrame(frame).setPosition(x, y - this.kind.glyphUp - (gauge ? 2 : 0) - hop + float);
  }

  destroy(): void { for (const o of [this.shadow, this.body, this.arms, this.dish, this.glyph]) o?.destroy(); }
}

/** Short bursts of vapour from the drones' thrusters. */
class Puffs {
  private readonly pool: { img: Img; x: number; y: number; vx: number; vy: number; t: number }[] = [];
  constructor(private readonly scene: Phaser.Scene) {}
  add(x: number, y: number, vx: number, vy: number, base: number): void {
    let p = this.pool.find((q) => q.t < 0);
    if (!p) { p = { img: bit(this.scene, 'puff0', 0), x: 0, y: 0, vx: 0, vy: 0, t: -1 }; this.pool.push(p); }
    Object.assign(p, { x, y, vx, vy, t: 0 });
    p.img.setDepth(DEPTH.stand + base - 0.5);
  }
  update(dt: number): void {
    for (const p of this.pool) {
      if (p.t < 0) { p.img.setVisible(false); continue; }
      p.t += dt;
      const slow = Math.exp(-dt * 4);
      p.vx *= slow; p.vy *= slow;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const i = Math.floor(p.t / 0.1);
      if (i >= PUFFS) { p.t = -1; p.img.setVisible(false); continue; }
      p.img.setVisible(true).setFrame(`puff${i}`).setPosition(Math.round(p.x), Math.round(p.y));
    }
  }
  destroy(): void { for (const p of this.pool) p.img.destroy(); }
}

// ================================================================ everything together

export class ActorsView implements ActorsViewApi {
  private readonly player: PlayerView;
  private readonly puffs: Puffs;
  private readonly drones = new Map<string, DroneView>();
  private readonly cameras = new Map<string, Img>();
  private readonly bolts: { body: Img; shadow: Img }[] = [];

  constructor(private readonly scene: Phaser.Scene, room: RoomDef) {
    bakeActors(scene);
    this.player = new PlayerView(scene, room);
    this.puffs = new Puffs(scene);
  }

  update(f: ActorsFrame): void {
    this.player.update(f.player, f.time, f.dt);
    this.updateDrones(f);
    for (const c of f.cameras) this.updateCamera(c, f.time);
    this.updateBolts(f);
    this.puffs.update(f.dt);
  }

  private updateDrones(f: ActorsFrame): void {
    for (const d of f.drones) {
      let view = this.drones.get(d.id);
      if (!view) { view = new DroneView(this.scene, d, this.puffs); this.drones.set(d.id, view); }
      view.update(d, f.time, f.dt);
    }
    if (this.drones.size > f.drones.length) {
      for (const [id, view] of this.drones) if (!f.drones.some((d) => d.id === id)) { view.destroy(); this.drones.delete(id); }
    }
  }

  private updateCamera(c: CameraSim, time: number): void {
    let img = this.cameras.get(c.id);
    if (!img) { img = bit(this.scene, 'cam/4/off', DEPTH.stand + c.y).setPosition(Math.round(c.x), Math.round(c.y)); this.cameras.set(c.id, img); }
    // Steady red goes with the red cone, once the camera is sure. Until then red flashes through the amber, longer each time.
    const flash = c.seeing && (time * 4) % 1 < c.awareness * 0.6;
    const eye: CamEye = !c.on ? 'off' : c.awareness >= 1 || flash ? 'seen' : c.seeing || c.awareness > 0.05 ? 'wary' : 'calm';
    img.setFrame(`cam/${facingIndex(c.facing)}/${eye}`);
  }

  private updateBolts(f: ActorsFrame): void {
    f.bolts.forEach((b, i) => {
      const v = (this.bolts[i] ??= { body: bit(this.scene, 'bolt/0', 0), shadow: bit(this.scene, 'shadow/bolt', DEPTH.contactShadow) });
      const turn = ((Math.round((b.spin / (Math.PI * 2)) * BOLT_TURNS) % BOLT_TURNS) + BOLT_TURNS) % BOLT_TURNS;
      v.body.setVisible(true).setFrame(`bolt/${turn}`).setPosition(Math.round(b.x), Math.round(b.y - b.z) - 1).setDepth(DEPTH.stand + b.y);
      v.shadow.setVisible(true).setPosition(Math.round(b.x), Math.round(b.y));
    });
    for (let i = f.bolts.length; i < this.bolts.length; i++) { this.bolts[i].body.setVisible(false); this.bolts[i].shadow.setVisible(false); }
  }

  destroy(): void {
    this.player.destroy();
    this.puffs.destroy();
    for (const v of this.drones.values()) v.destroy();
    for (const c of this.cameras.values()) c.destroy();
    for (const b of this.bolts) { b.body.destroy(); b.shadow.destroy(); }
    this.drones.clear(); this.cameras.clear(); this.bolts.length = 0;
  }
}

/** Every direction, for pages that list the drawings. */
export { DIRS };
