import { ORDERLY, PORTER, SENSE } from './config';
import { findPath } from './nav';
import { angleDiff, canSee, castFan } from './sight';
import { TILE, type DroneDef, type DroneMood, type DroneSim, type GameEvent, type MoveMode, type Vec, type ZoneId } from './types';
import type { RoomGrid } from './grid';

const RAD = Math.PI / 180;
const centre = ([x, y]: [number, number]): Vec => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });

/** What a drone can know about the world. */
export interface DroneCtx {
  grid: RoomGrid;
  relaxed: boolean;
  escape: boolean;
  player: { x: number; y: number; lit: boolean; move: MoveMode; hiddenIn: string | null };
  alarmLeft: number;
  zoneOn(z: ZoneId | null): boolean;
  /** Share of its usual range that can be seen from here. */
  clear(x: number, y: number): number;
  /** Can this drone fly over the tile? `dark` allows unlit zones. */
  pass(tx: number, ty: number, type: DroneDef['type'], dark: boolean): boolean;
  raiseAlarm(d: Drone): void;
  emit(e: GameEvent): void;
  random(): number;
}

/** Seconds of being seen needed to fill awareness, as a rate per second. */
export function senseRate(dist: number, range: number, move: MoveMode, relaxed: boolean): number {
  const t = Math.min(1, dist / range);
  const base = 1 / (SENSE.fillNear + (SENSE.fillFar - SENSE.fillNear) * t);
  const how = move === 'idle' ? SENSE.still : SENSE[move];
  return base * how * (relaxed ? SENSE.relaxed : 1);
}

export class Drone implements DroneSim {
  readonly id: string;
  readonly type: 'orderly' | 'porter';
  x: number; y: number;
  facing: number;
  mood: DroneMood = 'patrol';
  awareness = 0;
  awake: number;
  speed = 0;
  cone: number[] = [];
  coneDark: number[] = [];
  /** Sees the player this instant. */
  sees = false;
  /** Hiding place it watched the player climb into. */
  sawHide: string | null = null;

  private readonly route: Vec[];
  private leg = 1;
  private step = 1;
  private wait = 0;
  private target: Vec = { x: 0, y: 0 };
  private path: Vec[] = [];
  private repath = 0;
  private timer = 0;
  private lost = 0;
  private reserve: number;
  private goingDown = false;
  private readonly spec: typeof ORDERLY | typeof PORTER;

  constructor(readonly def: DroneDef, awakeNow: boolean) {
    this.id = def.id;
    this.type = def.type;
    this.spec = def.type === 'orderly' ? ORDERLY : PORTER;
    this.route = def.route.map(centre);
    this.x = this.route[0].x; this.y = this.route[0].y;
    const next = this.route[1 % this.route.length];
    this.facing = Math.atan2(next.y - this.y, next.x - this.x);
    this.awake = awakeNow ? 1 : 0;
    this.goingDown = !awakeNow;
    this.reserve = this.spec.reserve;
    if (this.route.length < 2) this.leg = 0;
  }
  get active(): boolean { return this.awake >= 1; }
  get hunting(): boolean { return this.active && (this.mood === 'chase' || this.mood === 'search' || this.mood === 'suspicious'); }

  private setMood(m: DroneMood, ctx: DroneCtx): void {
    if (this.mood === m) return;
    this.mood = m;
    this.path = []; this.repath = 0;
    ctx.emit({ type: 'mood', id: this.id, mood: m, x: this.x, y: this.y });
  }
  /** A noise, a camera or the alarm points at a place. */
  alert(at: Vec, ctx: DroneCtx, urgent = false): void {
    if (!this.active || this.mood === 'chase') return;
    this.target = { ...at };
    this.path = []; this.repath = 0;
    if (this.mood !== 'suspicious') { this.wait = urgent ? 0.15 : 0.55; this.setMood('suspicious', ctx); }
    this.awareness = Math.max(this.awareness, SENSE.suspiciousAt);
  }

  update(dt: number, ctx: DroneCtx): void {
    this.updatePower(dt, ctx);
    if (!this.active) { this.sees = false; this.cone = []; this.coneDark = []; this.speed = 0; return; }
    this.look(dt, ctx);
    switch (this.mood) {
      case 'patrol': this.patrol(dt, ctx); break;
      case 'suspicious': this.investigate(dt, ctx); break;
      case 'search': this.search(dt, ctx); break;
      case 'chase': this.chase(dt, ctx); break;
      case 'return': this.goBack(dt, ctx); break;
    }
    const arc = this.spec.fov * RAD, clear = ctx.clear(this.x, this.y);
    this.cone = castFan(ctx.grid, this.x, this.y, this.facing, arc, this.spec.lit * clear);
    this.coneDark = castFan(ctx.grid, this.x, this.y, this.facing, arc, this.spec.dark * clear);
  }

  private updatePower(dt: number, ctx: DroneCtx): void {
    if (this.type === 'porter') { this.awake = 1; return; }
    const home = ctx.zoneOn(this.def.zone);
    const here = ctx.grid.zoneAt(this.x, this.y);
    const strayed = here !== null && !ctx.zoneOn(here);
    let up = home;
    this.spent = false;
    if (this.active && (!home || strayed)) {
      if (this.mood === 'chase' && this.reserve > 0) {
        this.reserve -= dt * (ctx.escape ? 4 : 1);
        up = true;
      } else if (home) { this.spent = true; if (this.mood !== 'return') this.setMood('return', ctx); }
    } else if (home) this.reserve = Math.min(this.spec.reserve, this.reserve + dt);
    if (up) {
      if (this.goingDown) { this.goingDown = false; ctx.emit({ type: 'droneWake', id: this.id, x: this.x, y: this.y }); }
      if (this.awake < 1) {
        this.awake = Math.min(1, this.awake + dt / 3);
        if (this.awake >= 1) { this.mood = 'return'; this.path = []; }
      }
    } else {
      if (!this.goingDown) {
        this.goingDown = true; this.awareness = 0; this.sawHide = null; this.mood = 'patrol';
        ctx.emit({ type: 'droneLand', id: this.id, x: this.x, y: this.y });
      }
      this.awake = Math.max(0, Math.min(this.awake, 0.999) - dt);
    }
  }

  private spent = false;
  private look(dt: number, ctx: DroneCtx): void {
    if (this.spent) { this.sees = false; this.awareness = 0; return; }
    const p = ctx.player;
    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy);
    const range = (p.lit ? this.spec.lit : this.spec.dark) * ctx.clear(this.x, this.y);
    const inCone = d <= range && Math.abs(angleDiff(Math.atan2(dy, dx), this.facing)) <= (this.spec.fov * RAD) / 2;
    this.sees = p.hiddenIn === null && (inCone || d < 15) && canSee(ctx.grid, this.x, this.y, p.x, p.y);
    if (this.sees) {
      this.awareness = Math.min(1, this.awareness + senseRate(d, range, p.move, ctx.relaxed) * dt);
      this.lost = 0;
      if (this.awareness >= 1 && this.mood !== 'chase') { this.setMood('chase', ctx); ctx.raiseAlarm(this); }
      else if (this.awareness >= SENSE.suspiciousAt && (this.mood === 'patrol' || this.mood === 'return')) this.alert(p, ctx);
      if (this.mood === 'suspicious' || this.mood === 'search' || this.mood === 'chase') this.target = { x: p.x, y: p.y };
    } else {
      this.lost += dt;
      const floor = this.mood === 'suspicious' || this.mood === 'search' ? 0.25 : this.mood === 'chase' ? 0.6 : 0;
      this.awareness = Math.max(Math.min(this.awareness, floor), this.awareness - SENSE.decay * dt);
    }
  }

  private turnTo(angle: number, dt: number, rate: number = this.spec.turn): number {
    const diff = angleDiff(angle, this.facing);
    this.facing += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
    return Math.abs(diff);
  }
  /** Straight-line step. True on arrival. */
  private stepTo(t: Vec, top: number, dt: number, grid: RoomGrid): boolean {
    const dx = t.x - this.x, dy = t.y - this.y, d = Math.hypot(dx, dy);
    if (d < 1) { this.x = t.x; this.y = t.y; return true; }
    const off = this.turnTo(Math.atan2(dy, dx), dt);
    const want = off > 1.1 ? top * 0.12 : off > 0.4 ? top * 0.55 : top;
    this.speed += Math.sign(want - this.speed) * Math.min(Math.abs(want - this.speed), 260 * dt);
    const go = Math.min(d, this.speed * dt);
    const nx = this.x + (dx / d) * go, ny = this.y + (dy / d) * go;
    const ahead = 9;
    if (grid.solid(Math.floor((nx + (dx / d) * ahead) / TILE), Math.floor((ny + (dy / d) * ahead) / TILE)) && d > ahead) { this.speed = 0; return false; }
    this.x = nx; this.y = ny;
    return d - go < 1;
  }
  /** Path-finding step. 'none' when there is no way there. */
  private travel(to: Vec, top: number, dt: number, ctx: DroneCtx, dark: boolean): 'moving' | 'there' | 'none' {
    if (Math.hypot(to.x - this.x, to.y - this.y) < 7) return 'there';
    this.repath -= dt;
    if (this.repath <= 0 || this.path.length === 0) {
      this.repath = this.mood === 'chase' ? 0.25 : 0.8;
      const pass = (x: number, y: number) => ctx.pass(x, y, this.type, dark);
      const found = findPath(ctx.grid.w, ctx.grid.h, pass, this, to);
      if (!found) { this.path = []; return 'none'; }
      this.path = found;
      if (found.length > 1 && canSee(ctx.grid, this.x, this.y, found[1].x, found[1].y) && Math.hypot(found[0].x - this.x, found[0].y - this.y) < 10) this.path.shift();
    }
    if (this.path.length > 0 && this.stepTo(this.path[0], top, dt, ctx.grid)) this.path.shift();
    return this.path.length === 0 ? 'there' : 'moving';
  }

  private patrol(dt: number, ctx: DroneCtx): void {
    if (this.route.length < 2) { this.turnTo(this.facing + 1, dt, 0.5); return; }
    if (this.wait > 0) {
      this.wait -= dt; this.speed = 0;
      const n = this.route[this.leg];
      if (this.wait < 0.35) this.turnTo(Math.atan2(n.y - this.y, n.x - this.x), dt);
      return;
    }
    if (this.stepTo(this.route[this.leg], this.spec.patrol, dt, ctx.grid)) {
      this.wait = this.def.pause ?? 0.6;
      if (this.def.pingPong) {
        if (this.leg + this.step < 0 || this.leg + this.step >= this.route.length) this.step = -this.step;
        this.leg += this.step;
      } else this.leg = (this.leg + 1) % this.route.length;
    }
  }
  private investigate(dt: number, ctx: DroneCtx): void {
    if (this.wait > 0) {
      this.wait -= dt; this.speed = 0;
      this.turnTo(Math.atan2(this.target.y - this.y, this.target.x - this.x), dt, 5);
      return;
    }
    if (this.travel(this.target, this.spec.look, dt, ctx, false) !== 'moving') this.beginSearch(ctx);
  }
  private beginSearch(ctx: DroneCtx): void {
    this.setMood('search', ctx);
    this.timer = SENSE.search; this.wait = 0.9;
  }
  private search(dt: number, ctx: DroneCtx): void {
    this.timer -= dt;
    if (this.sees && this.awareness > 0.5) { this.travel(this.target, this.spec.look, dt, ctx, this.type === 'porter'); return; }
    if (this.wait > 0) {
      this.wait -= dt; this.speed = 0;
      this.facing += Math.sin(this.timer * 2.4) * 1.9 * dt;
      if (this.wait <= 0) {
        for (let i = 0; i < 6; i++) {
          const a = ctx.random() * Math.PI * 2, r = (1.5 + ctx.random() * 2.5) * TILE;
          const t = { x: this.target.x + Math.cos(a) * r, y: this.target.y + Math.sin(a) * r };
          if (ctx.pass(Math.floor(t.x / TILE), Math.floor(t.y / TILE), this.type, false)) { this.spot = t; this.path = []; break; }
        }
      }
    } else if (this.travel(this.spot, this.spec.look, dt, ctx, false) !== 'moving') this.wait = 1.1;
    if (this.timer <= 0) {
      if (ctx.alarmLeft > 0) { this.timer = SENSE.search; } else { this.sawHide = null; this.setMood('return', ctx); }
    }
  }
  private spot: Vec = { x: 0, y: 0 };
  private chase(dt: number, ctx: DroneCtx): void {
    // For a moment after losing sight it still knows which way you went.
    if (this.lost < 0.7 && ctx.player.hiddenIn === null) this.target = { x: ctx.player.x, y: ctx.player.y };
    const got = this.travel(this.target, this.spec.chase, dt, ctx, true);
    if (got !== 'moving' && !this.sees && this.sawHide === null && this.lost > 0.7) this.beginSearch(ctx);
    if (got === 'none') this.turnTo(Math.atan2(this.target.y - this.y, this.target.x - this.x), dt);
  }
  private goBack(dt: number, ctx: DroneCtx): void {
    let best = 0, bestD = Infinity;
    this.route.forEach((r, i) => { const d = Math.hypot(r.x - this.x, r.y - this.y); if (d < bestD) { bestD = d; best = i; } });
    if (this.path.length === 0) this.target = this.route[best];
    const got = this.travel(this.target, this.spec.patrol, dt, ctx, true);
    if (got === 'none') { this.speed = 0; return; }
    if (got !== 'moving') {
      this.leg = this.route.indexOf(this.target);
      if (this.leg < 0) this.leg = best;
      this.wait = 0.3;
      this.setMood('patrol', ctx);
    }
  }
}
