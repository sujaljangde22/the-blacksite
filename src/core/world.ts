// The whole game, without drawing: movement, power, doors, drones, noise, items, saving, the escape.
import { CAMERA, DOOR, ESCAPE, FOG, LOGS_FOR_BLACKOUT, NOISE, PLAYER, POWER, SENSE } from './config';
import { BOARDS, isSolved, type Board } from './circuit';
import { Drone, senseRate, type DroneCtx } from './drone';
import { doorOpens, ductOpens, isOn, laserBlocks } from './gates';
import { RoomGrid } from './grid';
import { angleDiff, canSee, castFan, castRay, falloff, rotorAt, type SightGrid } from './sight';
import { footprint } from './solid';
import { clone, type SaveFile } from './state';
import {
  DECOR, TILE,
  type BoltSim, type CameraDef, type CameraSim, type Dir, type DoorObj, type Flag, type GameEvent, type GameState, type HideObj, type LiftObj,
  type LightDef, type MachineObj, type MaglockObj, type LaserObj, type ContainerObj, type ObjState, type PanelObj, type PlayerSim, type RoomDef, type RoomId,
  type RoomObject, type SwitchObj, type TerminalId, type TerminalObj, type Vec, type ZoneId,
} from './types';
import type { HudView, PanelView } from '../contracts';
import { FEEDS_LINKED, FEEDS_UNLINKED, PANEL_GROUPS, ROOM_NAMES, ZONES, ZONE_IDS, zoneName } from '../content/zones';
import { CODES } from '../content/logs';
import { ITEMS } from '../content/items';
import { objective } from '../content/objectives';

export interface PlayerInput {
  /** -1..1 each */
  mx: number; my: number;
  run: boolean; sneak: boolean;
  /** True only on the frame the key goes down. */
  use: boolean;
  /** True while held. */
  throwing: boolean;
}
export const NO_INPUT: PlayerInput = { mx: 0, my: 0, run: false, sneak: false, use: false, throwing: false };

interface DoorLive { def: DoorObj; open: number; want: boolean; timer: number; blocked: boolean }
interface Focus { obj: RoomObject; text: string; ok: boolean; act: () => void }
type Ending = 'caught' | 'timeUp' | 'room' | 'lift' | null;

const DIR_VEC: Record<Dir, Vec> = { n: { x: 0, y: -1 }, e: { x: 1, y: 0 }, s: { x: 0, y: 1 }, w: { x: -1, y: 0 } };
const STEP = 1 / 60;

export class World {
  state: GameState;
  room!: RoomDef;
  grid!: RoomGrid;
  readonly player: PlayerSim = {
    x: 0, y: 0, dir: 's', move: 'idle', act: null, hiddenIn: null, light: 0, lit: false, noise: 0, aim: null,
  };
  drones: Drone[] = [];
  cameras: (CameraSim & { def: CameraDef; rest: number })[] = [];
  bolts: (BoltSim & { from: Vec; to: Vec; t: number })[] = [];
  since = Object.fromEntries(ZONE_IDS.map((z) => [z, 99])) as Record<ZoneId, number>;
  alarm: { zone: ZoneId; left: number } | null = null;
  time = 0;
  /** Set once by whatever ends play first; nothing else can happen until the scene deals with it. */
  over: Ending = null;
  /** Seconds until the lift arrives. */
  liftWait: number | null = null;
  focus: Focus | null = null;

  private events: GameEvent[] = [];
  private save: SaveFile;
  private doors = new Map<string, DoorLive>();
  private gates = new Map<string, { obj: MaglockObj | LaserObj | ContainerObj | LiftObj; open: number; closed: boolean }>();
  private running = new Map<string, number>();
  private pulses: { x: number; y: number; r: number; at: number; source: 'machine' | 'valve' | 'crane' }[] = [];
  private blackouts: { zone: ZoneId; left: number }[] = [];
  private lights: { def: LightDef; grid: SightGrid; x: number; y: number }[] = [];
  /** Zones in the order they were lit, oldest first. */
  private litOrder: ZoneId[] = [];
  private vx = 0;
  private vy = 0;
  private stride = 0;
  private actLeft = 0;
  private afterAct: (() => void) | null = null;
  private aimTime = 0;
  private aimDir: Vec = { x: 0, y: 1 };
  private debrisCool = 0;
  private carry = 0;
  private seed = 1;

  constructor(
    private readonly rooms: Record<RoomId, RoomDef>,
    save: SaveFile | { fresh: GameState },
    private readonly opts: { relaxed: boolean; onSave?: (f: SaveFile) => void } = { relaxed: false },
  ) {
    if ('fresh' in save) {
      this.state = save.fresh;
      this.save = { checkpoint: clone(save.fresh), escapeStart: null };
      this.enter('lab', 'start');
    } else {
      this.save = { checkpoint: clone(save.checkpoint), escapeStart: save.escapeStart && clone(save.escapeStart) };
      this.state = clone(save.checkpoint);
      this.build();
    }
  }

  // ------------------------------------------------------------------ rooms and checkpoints

  /** Move to another room and save there. */
  enter(to: RoomId, spawn: string): void {
    const s = this.state;
    s.room = to;
    const def = this.rooms[to];
    const duct = spawn.startsWith('duct:') ? def.objects.find((o) => o.id === spawn.slice(5)) : undefined;
    if (duct && duct.kind === 'duct') {
      const v = DIR_VEC[duct.face];
      let ty = duct.y + v.y, tx = duct.x + v.x;
      while (def.grid[ty]?.[tx] === '#') { tx += v.x; ty += v.y; }
      s.at = { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, dir: duct.face };
    } else {
      const p = def.spawns[spawn] ?? Object.values(def.spawns)[0];
      s.at = { x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE, dir: p.dir };
    }
    const first = !s.visited.includes(to);
    if (first) s.visited.push(to);
    this.build(this.blackouts);
    // During the escape only the start and the Laboratory hall are checkpoints.
    if (!s.escape || (to === 'lab' && this.save.checkpoint.room !== 'lab')) this.checkpoint();
  }

  /** Sets the room up from the state. Blackouts passed in carry on through the door. */
  private build(dark: World['blackouts'] = []): void {
    const s = this.state;
    this.room = this.rooms[s.room];
    this.grid = new RoomGrid(this.room);
    this.over = null; this.alarm = null; this.focus = null;
    this.bolts = []; this.pulses = []; this.blackouts = dark; this.pendingUse = false; this.keep = false;
    this.running.clear(); this.doors.clear(); this.gates.clear();
    this.vx = this.vy = 0; this.stride = 0; this.actLeft = 0; this.afterAct = null; this.carry = 0;
    this.liftWait = s.flags.includes('liftCalled') && !s.flags.includes('liftHere') ? this.liftWait ?? ESCAPE.liftTime : null;
    if (s.escape) for (const z of ZONE_IDS) s.zones[z] = !dark.some((b) => b.zone === z);
    this.litOrder = [...this.litOrder, ...ZONE_IDS.filter((z) => !this.litOrder.includes(z))].filter((z) => s.zones[z]);
    for (const z of ZONE_IDS) this.since[z] = 99;
    Object.assign(this.player, { x: s.at.x, y: s.at.y, dir: s.at.dir, move: 'idle', act: null, hiddenIn: null, noise: 0, aim: null });
    for (const o of this.room.objects) {
      if (o.kind === 'door') {
        const open = s.openDoors.includes(o.id) || s.wedgedDoor === o.id;
        this.doors.set(o.id, { def: o, open: open ? 1 : 0, want: open, timer: 0, blocked: !open });
        if (open) this.grid.block(o, false);
      } else if (o.kind === 'maglock' || o.kind === 'laser' || o.kind === 'container' || o.kind === 'lift') {
        const open = this.gateWants(o);
        this.gates.set(o.id, { obj: o, open: open ? 1 : 0, closed: !open });
        if (open) this.grid.block(o, false);
      }
    }
    this.drones = this.room.drones.filter((d) => !d.escapeOnly || s.escape).map((d) => new Drone(d, d.type === 'porter' || s.zones[d.zone]));
    this.cameras = this.room.cameras.map((def) => ({
      def, id: def.id, x: (def.x + 0.5) * TILE, y: (def.y + 0.5) * TILE, facing: (def.angle * Math.PI) / 180, on: s.zones[def.zone], seeing: false, awareness: 0, cone: [], coneDark: [], rest: 0,
    }));
    const housings = this.room.decor.filter((d) => d.key === 'coreVessel').map((d) => ({ x: d.x, y: d.y, w: DECOR[d.key].w, h: DECOR[d.key].h }));
    const open = this.grid.without(housings);
    this.lights = this.room.lights.map((def) => ({ def, grid: def.rotor ? open : this.grid, x: (def.x + 0.5) * TILE, y: (def.y + 0.5) * TILE }));
    this.updateLight();
  }

  /** Save here, unless something is hunting the player. */
  checkpoint(): boolean {
    if (this.over || this.alarm || this.drones.some((d) => d.hunting)) return false;
    const s = this.state, p = this.player;
    s.at = { x: p.x, y: p.y, dir: p.dir };
    const snap = clone(s);
    if (snap.escape) {
      snap.escape.remaining = Math.max(snap.escape.remaining, ESCAPE.minAtCheckpoint);
      for (const z of ZONE_IDS) snap.zones[z] = true;
      snap.flags = snap.flags.filter((f) => f !== 'liftCalled' && f !== 'liftHere');
    }
    this.save = { checkpoint: snap, escapeStart: this.save.escapeStart };
    this.opts.onSave?.(this.save);
    this.emit({ type: 'checkpoint' });
    return true;
  }
  /** Something worth keeping has happened. It is saved as soon as nothing is hunting the player. */
  private keep = false;
  /** Saves progress, but still puts the player back where the last checkpoint was, never in front of a patrol. */
  private keepProgress(): void {
    const was = this.save.checkpoint;
    if (this.state.escape || was.room !== this.state.room) { this.keep = false; return; }
    if (this.over || this.alarm || this.actLeft > 0 || this.drones.some((d) => d.hunting)) return;
    this.keep = false;
    this.save = { checkpoint: { ...clone(this.state), at: { ...was.at } }, escapeStart: this.save.escapeStart };
    this.opts.onSave?.(this.save);
    this.emit({ type: 'checkpoint' });
  }
  /** After being caught, or from the pause menu. After running out of time, back to the start of the escape. */
  restart(): void {
    const stats = { ...this.state.stats };
    const from = this.over === 'timeUp' && this.save.escapeStart ? this.save.escapeStart : this.save.checkpoint;
    this.state = clone(from);
    this.state.stats = stats;
    if (from === this.save.escapeStart) {
      // The senses setting may have changed since the escape began.
      this.state.escape!.remaining = ESCAPE.time + (this.opts.relaxed ? ESCAPE.relaxedExtra : 0);
      this.save.checkpoint = clone(this.state);
    }
    // The time and the catches count even if the player leaves now.
    this.save.checkpoint.stats = { ...stats };
    this.opts.onSave?.(this.save);
    this.build();
  }

  // ------------------------------------------------------------------ helpers

  private emit(e: GameEvent): void { this.events.push(e); }
  /** Events since the last call. */
  drain(): GameEvent[] { const e = this.events; this.events = []; return e; }
  private random = (): number => { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; };
  has(f: Flag): boolean { return this.state.flags.includes(f); }
  private setFlag(f: Flag): void { if (!this.has(f)) { this.state.flags.push(f); this.emit({ type: 'flag', flag: f }); this.keep = true; } }
  private zoneOn = (z: ZoneId | null): boolean => isOn(this.state, z);

  /** Drones within earshot come to look. */
  noise(x: number, y: number, r: number, source: Extract<GameEvent, { type: 'noise' }>['source']): void {
    if (r <= 0) return;
    this.emit({ type: 'noise', x, y, r, source });
    for (const d of this.drones) {
      if (!d.active) continue;
      const dist = Math.hypot(d.x - x, d.y - y);
      const hearing = d.type === 'porter' ? 1.6 : 1;
      // Walls muffle.
      const reach = r * hearing * (source === 'crane' || canSee(this.grid, d.x, d.y, x, y) ? 1 : 0.65);
      if (dist <= reach) d.alert({ x, y }, this.ctx, source !== 'step');
    }
  }

  private readonly ctx: DroneCtx = ((world: World): DroneCtx => ({
    get grid() { return world.grid; },
    get relaxed() { return world.opts.relaxed; },
    get escape() { return world.state.escape !== null; },
    get player() { return world.player; },
    get alarmLeft() { return world.alarm?.left ?? 0; },
    zoneOn: (z) => world.zoneOn(z),
    clear: (x, y) => world.clearAt(x, y),
    pass: (tx, ty, type, dark) => world.dronePass(tx, ty, type, dark),
    raiseAlarm: (d) => world.raiseAlarm(d),
    emit: (e) => world.emit(e),
    random: () => world.random(),
  }))(this);

  private clearAt(x: number, y: number): number { return this.state.zones[FOG.zone] && this.grid.zoneAt(x, y) === FOG.zone ? FOG.sight : 1; }
  private dronePass(tx: number, ty: number, type: 'orderly' | 'porter', dark: boolean): boolean {
    if (this.grid.solid(tx, ty)) {
      const door = this.doorAt(tx, ty);
      if (!door || door.def.crossRoom || door.def.zone === null || !this.zoneOn(door.def.zone)) return false;
    }
    if (type === 'porter' || dark) return true;
    const z = this.grid.zoneTile(tx, ty);
    return z === null || this.zoneOn(z);
  }
  private doorAt(tx: number, ty: number): DoorLive | undefined {
    for (const d of this.doors.values()) if (tx >= d.def.x && ty >= d.def.y && tx < d.def.x + d.def.w && ty < d.def.y + d.def.h) return d;
    return undefined;
  }
  private raiseAlarm(by: Drone): void {
    if (!this.alarm) { this.state.stats.spotted++; this.emit({ type: 'alarm', on: true, zone: by.def.zone }); }
    this.alarm = { zone: by.def.zone, left: SENSE.alarm };
    for (const d of this.drones) if (d !== by && d.def.zone === by.def.zone) d.alert(this.player, this.ctx, true);
  }

  // ------------------------------------------------------------------ time

  step(input: PlayerInput, dt: number): void {
    // Long frames are cut short, and time moves in small even steps so nothing is skipped.
    this.carry += Math.min(dt, 0.1);
    let use = input.use;
    while (this.carry >= STEP && !this.over) {
      this.carry -= STEP;
      this.tick(use ? input : { ...input, use: false }, STEP);
      use = false;
    }
    if (use && !this.over) this.pendingUse = true;
  }
  private pendingUse = false;

  private tick(input: PlayerInput, dt: number): void {
    const s = this.state;
    this.time += dt;
    s.stats.time += dt;
    for (const z of ZONE_IDS) this.since[z] += dt;
    this.updateEscape(dt);
    if (this.over) return;
    this.updateDoors(dt);
    this.updateGates(dt);
    this.updateMachines(dt);
    this.updatePlayer(input, dt);
    if (this.over) return;
    this.updateLight();
    this.updateBolts(dt);
    for (const d of this.drones) d.update(dt, this.ctx);
    this.spreadDrones();
    this.updateCameras(dt);
    this.updateAlarm(dt);
    if (this.keep) this.keepProgress();
    this.updateFocus();
    if (input.use || this.pendingUse) { this.pendingUse = false; this.use(); }
    this.checkCaught();
  }

  private updateEscape(dt: number): void {
    const s = this.state;
    if (!s.escape) return;
    for (const b of this.blackouts) {
      b.left -= dt;
      if (b.left <= 0) this.setZone(b.zone, true);
    }
    this.blackouts = this.blackouts.filter((b) => b.left > 0);
    if (this.liftWait !== null) {
      this.liftWait -= dt;
      if (this.liftWait <= 0) { this.liftWait = null; this.setFlag('liftHere'); this.emit({ type: 'liftOpen' }); }
    } else if (!this.has('liftHere')) {
      s.escape.remaining = Math.max(0, s.escape.remaining - dt);
      if (s.escape.remaining === 0) { this.over = 'timeUp'; this.emit({ type: 'timeUp' }); }
    }
  }

  private overlaps(r: { x: number; y: number; w: number; h: number }, x: number, y: number, hw: number, hh: number): boolean {
    return x + hw > r.x * TILE && x - hw < (r.x + r.w) * TILE && y + hh > r.y * TILE && y - hh < (r.y + r.h) * TILE;
  }
  /** Nothing closes on the player or on a drone. */
  private clear(o: RoomObject): boolean {
    const r = footprint(o);
    if (this.overlaps(r, this.player.x, this.player.y, PLAYER.halfW + 1, PLAYER.halfH + 1)) return false;
    return !this.drones.some((d) => this.overlaps(r, d.x, d.y, 8, 8));
  }

  private updateDoors(dt: number): void {
    for (const d of this.doors.values()) {
      const powered = this.zoneOn(d.def.zone), manual = d.def.zone === null, wedged = this.state.wedgedDoor === d.def.id;
      if (!manual && !d.def.crossRoom && powered) {
        const cx = (d.def.x + d.def.w / 2) * TILE, cy = (d.def.y + d.def.h / 2) * TILE;
        if (this.drones.some((r) => r.active && (r.speed > 0 || r.mood !== 'patrol') && Math.hypot(r.x - cx, r.y - cy) < 44)) this.openDoor(d);
      }
      if (d.want && !manual && !wedged && powered) {
        if (this.clear(d.def)) d.timer -= dt; else d.timer = Math.max(d.timer, 0.6);
        if (d.timer <= 0) { d.want = false; this.emit({ type: 'door', id: d.def.id, open: false, manual }); }
      }
      // With no power a powered door stops exactly where it is.
      if (!manual && !powered && !wedged) continue;
      const goal = d.want || wedged ? 1 : 0;
      if (d.open === goal) continue;
      if (goal === 0 && !this.clear(d.def)) { d.want = true; d.timer = 0.6; continue; }
      const rate = dt / (manual ? DOOR.manualTime : DOOR.poweredTime);
      d.open = goal ? Math.min(1, d.open + rate) : Math.max(0, d.open - rate);
      const blocked = d.open < 0.6;
      if (blocked !== d.blocked) { d.blocked = blocked; this.grid.block(d.def, blocked); }
    }
  }
  private openDoor(d: DoorLive): void {
    if (!d.want) this.emit({ type: 'door', id: d.def.id, open: true, manual: d.def.zone === null });
    d.want = true; d.timer = DOOR.autoClose;
  }

  private gateWants(o: MaglockObj | LaserObj | ContainerObj | LiftObj): boolean {
    switch (o.kind) {
      case 'laser': return !laserBlocks(o, this.state);
      case 'container': return this.has('crane');
      case 'lift': return this.has('liftHere');
      case 'maglock': {
        if (o.zones.every((z) => !this.state.zones[z])) return true;
        // From inside there is a push bar: it opens for anyone standing against it.
        const v = DIR_VEC[o.insideDir];
        const reach = { x: o.x + v.x * 1.5, y: o.y + v.y * 1.5, w: o.w, h: o.h };
        return this.overlaps(reach, this.player.x, this.player.y, PLAYER.halfW, PLAYER.halfH);
      }
    }
  }
  private updateGates(dt: number): void {
    for (const g of this.gates.values()) {
      const want = this.gateWants(g.obj);
      const time = { laser: 0.05, maglock: 0.7, container: 4, lift: 2.2 }[g.obj.kind];
      if (!want && g.open > 0 && !this.clear(g.obj)) continue;
      const goal = want ? 1 : 0;
      if (g.open === goal) continue;
      g.open = want ? Math.min(1, g.open + dt / time) : Math.max(0, g.open - dt / time);
      const closed = g.open < 0.7;
      if (closed !== g.closed) { g.closed = closed; this.grid.block(g.obj, closed); }
    }
  }

  private updateMachines(dt: number): void {
    for (const [id, left] of this.running) {
      const m = this.room.objects.find((o) => o.id === id) as MachineObj;
      const next = this.zoneOn(m.zone) ? left - dt : 0;
      if (next <= 0) { this.running.delete(id); this.emit({ type: 'machine', id, on: false }); } else {
        if (Math.floor(next) !== Math.floor(left)) this.noise((m.x + m.w / 2) * TILE, (m.y + m.h / 2) * TILE, NOISE.machine, 'machine');
        this.running.set(id, next);
      }
    }
    for (const p of this.pulses) if (this.time >= p.at) this.noise(p.x, p.y, p.r, p.source);
    this.pulses = this.pulses.filter((p) => this.time < p.at);
  }

  // ------------------------------------------------------------------ player

  private updatePlayer(input: PlayerInput, dt: number): void {
    const p = this.player;
    p.noise = Math.max(0, p.noise - dt * 90);
    this.debrisCool = Math.max(0, this.debrisCool - dt);
    if (this.actLeft > 0) {
      this.actLeft -= dt;
      this.vx = this.vy = 0; p.move = 'idle';
      if (this.actLeft <= 0) { p.act = null; const f = this.afterAct; this.afterAct = null; f?.(); }
      return;
    }
    let mx = input.mx, my = input.my;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    if (p.hiddenIn) { this.vx = this.vy = 0; p.move = 'idle'; p.aim = null; return; }
    if (this.updateAim(input, mx, my, dt)) { this.vx = this.vy = 0; p.move = 'idle'; return; }

    const mode = input.sneak ? 'sneak' : input.run ? 'run' : 'walk';
    const top = PLAYER[mode];
    const tx = mx * top, ty = my * top, step = PLAYER.accel * dt;
    this.vx += Math.max(-step, Math.min(step, tx - this.vx));
    this.vy += Math.max(-step, Math.min(step, ty - this.vy));
    const bx = p.x, by = p.y;
    this.slide(this.vx * dt, this.vy * dt, mx, my, top * dt);
    const gone = Math.hypot(p.x - bx, p.y - by);
    if (len > 0.1) p.dir = Math.abs(mx) > Math.abs(my) + 0.01 ? (mx > 0 ? 'e' : 'w') : Math.abs(my) > Math.abs(mx) + 0.01 ? (my > 0 ? 's' : 'n')
      : (p.dir === 'e' || p.dir === 'w') ? (mx > 0 ? 'e' : 'w') : (my > 0 ? 's' : 'n');
    p.move = len > 0.1 && gone > 0.05 ? mode : 'idle';
    this.footsteps(gone);
    for (const o of this.room.objects) {
      if (o.kind === 'exit' && this.overlaps(o, p.x, p.y, 1, 1)) { this.over = 'room'; this.emit({ type: 'room', to: o.to, spawn: o.spawn }); return; }
      if (o.kind === 'lift' && this.has('liftHere') && this.overlaps({ x: o.x, y: o.y, w: o.w, h: Math.max(1, o.h - 1) }, p.x, p.y, 1, 1)) { this.over = 'lift'; this.emit({ type: 'enterLift' }); return; }
    }
  }
  /** Move with sliding along walls, and a nudge around corners so doorways are never fiddly. */
  private slide(dx: number, dy: number, mx: number, my: number, reach: number): void {
    const p = this.player, g = this.grid, { halfW: hw, halfH: hh } = PLAYER;
    const free = (x: number, y: number) => !g.boxHits(x, y, hw, hh);
    if (!free(p.x, p.y)) { // Something closed on us: drift to the nearest clear spot.
      for (let r = 1; r < 24; r++) for (let a = 0; a < 16; a++) {
        const x = p.x + Math.cos((a * Math.PI) / 8) * r, y = p.y + Math.sin((a * Math.PI) / 8) * r;
        if (free(x, y)) { p.x = x; p.y = y; return; }
      }
      return;
    }
    if (free(p.x + dx, p.y)) p.x += dx;
    else {
      this.vx = 0;
      if (my === 0 && mx !== 0) for (const n of [1, 2, 3, 4, 5, 6]) {
        if (free(p.x + dx, p.y - n) && free(p.x, p.y - Math.min(n, reach))) { p.y -= Math.min(n, reach); break; }
        if (free(p.x + dx, p.y + n) && free(p.x, p.y + Math.min(n, reach))) { p.y += Math.min(n, reach); break; }
      }
    }
    if (free(p.x, p.y + dy)) p.y += dy;
    else {
      this.vy = 0;
      if (mx === 0 && my !== 0) for (const n of [1, 2, 3, 4, 5, 6]) {
        if (free(p.x - n, p.y + dy) && free(p.x - Math.min(n, reach), p.y)) { p.x -= Math.min(n, reach); break; }
        if (free(p.x + n, p.y + dy) && free(p.x + Math.min(n, reach), p.y)) { p.x += Math.min(n, reach); break; }
      }
    }
  }
  private footsteps(gone: number): void {
    const p = this.player;
    if (p.move === 'idle') { this.stride = Math.min(this.stride, 8); return; }
    this.stride += gone;
    const every = p.move === 'run' ? 30 : p.move === 'walk' ? 22 : 15;
    const zone = this.grid.zoneAt(p.x, p.y);
    const hum = zone !== null && this.state.zones[zone] ? 0.5 : 1;
    if (this.stride >= every) {
      this.stride -= every;
      this.emit({ type: 'step', move: p.move, floor: this.grid.floorAt(p.x, p.y) });
      const r = p.move === 'run' ? NOISE.run : p.move === 'walk' ? NOISE.walk : 0;
      if (r) { p.noise = r * hum; this.noise(p.x, p.y, r * hum, 'step'); }
    }
    if (p.move !== 'sneak' && this.debrisCool <= 0 && this.room.objects.some((o) => o.kind === 'debris' && this.overlaps(o, p.x, p.y, 2, 2))) {
      this.debrisCool = 0.55;
      p.noise = NOISE.debris;
      this.noise(p.x, p.y, NOISE.debris, 'debris');
    }
  }
  /** Returns true while aiming. */
  private updateAim(input: PlayerInput, mx: number, my: number, dt: number): boolean {
    const p = this.player;
    if (input.throwing && !p.aim) {
      if (this.state.bolts <= 0) { if (!this.noBolts) this.emit({ type: 'denied', id: 'bolts', text: 'No bolts' }); this.noBolts = true; return false; }
      this.aimTime = 0; this.aimDir = { ...DIR_VEC[p.dir] };
      p.aim = { x: p.x, y: p.y };
    }
    if (!input.throwing) this.noBolts = false;
    if (!p.aim) return false;
    this.aimTime += dt;
    if (mx || my) {
      const want = Math.atan2(my, mx), have = Math.atan2(this.aimDir.y, this.aimDir.x);
      const a = have + Math.max(-7 * dt, Math.min(7 * dt, angleDiff(want, have)));
      this.aimDir = { x: Math.cos(a), y: Math.sin(a) };
      p.dir = Math.abs(this.aimDir.x) > Math.abs(this.aimDir.y) ? (this.aimDir.x > 0 ? 'e' : 'w') : this.aimDir.y > 0 ? 's' : 'n';
    }
    const far = (3 + Math.min(1, this.aimTime / 0.7) * 5) * TILE;
    const walls: SightGrid = { w: this.grid.w, h: this.grid.h, opaque: (x, y) => this.grid.opaque(x, y) };
    const d = Math.max(4, castRay(walls, p.x, p.y, this.aimDir.x, this.aimDir.y, far) - 4);
    p.aim = { x: p.x + this.aimDir.x * d, y: p.y + this.aimDir.y * d };
    if (!input.throwing) {
      const to = p.aim; p.aim = null;
      this.state.bolts--;
      this.act('throw', 0.32);
      this.bolts.push({ x: p.x, y: p.y, z: 14, spin: 0, from: { x: p.x, y: p.y }, to, t: -0.12 });
      this.emit({ type: 'throw' });
    }
    return true;
  }
  private noBolts = false;
  /** Lowers the arm without throwing, for when play is interrupted. */
  cancelAim(): void { this.player.aim = null; }
  private act(kind: NonNullable<PlayerSim['act']>, time: number, after?: () => void): void {
    this.player.act = kind; this.actLeft = time; this.afterAct = after ?? null;
  }
  private updateBolts(dt: number): void {
    for (const b of this.bolts) {
      b.t += dt;
      const dist = Math.hypot(b.to.x - b.from.x, b.to.y - b.from.y), flight = 0.25 + dist / 320;
      const k = Math.max(0, Math.min(1, b.t / flight));
      b.x = b.from.x + (b.to.x - b.from.x) * k; b.y = b.from.y + (b.to.y - b.from.y) * k;
      b.z = 14 * (1 - k) + Math.sin(k * Math.PI) * (10 + dist * 0.12); b.spin = b.t * 14;
      if (k >= 1) { this.emit({ type: 'boltLand', x: b.x, y: b.y }); this.noise(b.x, b.y, NOISE.bolt, 'bolt'); b.t = Infinity; }
    }
    this.bolts = this.bolts.filter((b) => b.t !== Infinity);
  }
  /** Brightness at a point from fixtures that are on. */
  lightAt(x: number, y: number): number {
    let sum = 0;
    for (const l of this.lights) {
      if (l.def.zone !== null && (!this.state.zones[l.def.zone] || this.since[l.def.zone] < 0.4)) continue;
      const d = Math.hypot(x - l.x, y - l.y), r = l.def.r * TILE;
      if (d >= r || !canSee(l.grid, l.x, l.y, x, y)) continue;
      sum += (l.def.power ?? 1) * falloff(d / r) * rotorAt(l.def, Math.atan2(y - l.y, x - l.x), this.time);
    }
    return Math.min(1, sum);
  }
  private updateLight(): void {
    const p = this.player;
    p.light = this.lightAt(p.x, p.y);
    p.lit = p.hiddenIn === null && p.light >= SENSE.litAt;
  }

  // ------------------------------------------------------------------ watchers

  private spreadDrones(): void {
    for (let i = 0; i < this.drones.length; i++) for (let j = i + 1; j < this.drones.length; j++) {
      const a = this.drones[i], b = this.drones[j];
      if (!a.active || !b.active) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= 18 || d === 0) continue;
      const push = (18 - d) * 0.08;
      for (const [o, sgn] of [[a, -1], [b, 1]] as const) {
        const x = o.x + (dx / d) * push * sgn, y = o.y + (dy / d) * push * sgn;
        if (o.mood !== 'patrol' && !this.grid.boxHits(x, y, 7, 7)) { o.x = x; o.y = y; }
      }
    }
  }
  private updateCameras(dt: number): void {
    const p = this.player;
    for (const c of this.cameras) {
      c.on = this.zoneOn(c.def.zone) && this.since[c.def.zone] > 0.8;
      c.rest = Math.max(0, c.rest - dt);
      if (!c.on) { c.cone = []; c.coneDark = []; c.awareness = 0; c.seeing = false; continue; }
      const mid = (c.def.angle * Math.PI) / 180, half = (c.def.sweep * Math.PI) / 360;
      // Dwell at each end so there is a readable moment to move.
      const wave = Math.max(-1, Math.min(1, Math.sin((this.time * Math.PI * 2) / c.def.period) * 1.25));
      const want = mid + half * wave;
      if (c.seeing) c.facing += Math.max(-1.6 * dt, Math.min(1.6 * dt, angleDiff(Math.atan2(p.y - c.y, p.x - c.x), c.facing)));
      else c.facing += Math.max(-1.4 * dt, Math.min(1.4 * dt, angleDiff(want, c.facing)));
      let ty = c.def.y;
      while (ty < this.grid.h - 1 && ty < c.def.y + 3 && this.grid.opaque(c.def.x, ty)) ty++;
      const ox = c.x, oy = ty === c.def.y ? c.y : ty * TILE + 1;
      const arc = (CAMERA.fov * Math.PI) / 180, d = Math.hypot(p.x - ox, p.y - oy), clear = this.clearAt(ox, oy), range = (p.lit ? CAMERA.lit : CAMERA.dark) * clear;
      c.seeing = p.hiddenIn === null && d <= range && Math.abs(angleDiff(Math.atan2(p.y - oy, p.x - ox), c.facing)) <= arc / 2 && canSee(this.grid, ox, oy, p.x, p.y);
      c.awareness = c.seeing ? Math.min(1, c.awareness + senseRate(d, range, p.move, this.opts.relaxed) * dt) : Math.max(0, c.awareness - SENSE.decay * dt);
      if (c.awareness >= 1 && c.rest <= 0) {
        c.rest = 2.5; c.awareness = 0.5;
        this.emit({ type: 'cameraSpotted', id: c.id, x: c.x, y: c.y });
        const near = this.drones.filter((o) => o.active).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
        near?.alert(p, this.ctx, true);
      }
      c.cone = castFan(this.grid, ox, oy, c.facing, arc, CAMERA.lit * clear);
      c.coneDark = castFan(this.grid, ox, oy, c.facing, arc, CAMERA.dark * clear);
    }
  }
  private updateAlarm(dt: number): void {
    if (!this.alarm) return;
    if (this.drones.some((d) => d.mood === 'chase' && d.sees)) this.alarm.left = SENSE.alarm;
    else this.alarm.left -= dt;
    if (this.alarm.left <= 0 || !this.drones.some((d) => d.active)) { this.emit({ type: 'alarm', on: false, zone: this.alarm.zone }); this.alarm = null; }
  }
  private checkCaught(): void {
    if (this.over) return;
    const p = this.player;
    for (const d of this.drones) {
      if (!d.active || d.mood !== 'chase') continue;
      const reach = p.hiddenIn ? 26 : SENSE.catchDist;
      if (Math.hypot(d.x - p.x, d.y - p.y) > reach) continue;
      if (p.hiddenIn ? d.sawHide !== p.hiddenIn : !canSee(this.grid, d.x, d.y, p.x, p.y)) continue;
      this.over = 'caught';
      this.state.stats.caught++;
      p.act = 'caught'; p.hiddenIn = null; p.aim = null; p.move = 'idle';
      const zone = this.grid.zoneAt(p.x, p.y);
      this.emit({ type: 'caught', by: d.type === 'orderly' ? 'Orderly' : 'Porter', zone: zone ? zoneName(zone) : ROOM_NAMES[this.room.id] });
      return;
    }
  }

  // ------------------------------------------------------------------ using things

  private distTo(o: RoomObject): number {
    const r = footprint(o), p = this.player;
    const x = Math.max(r.x * TILE, Math.min((r.x + r.w) * TILE, p.x)), y = Math.max(r.y * TILE, Math.min((r.y + r.h) * TILE, p.y));
    return Math.hypot(x - p.x, y - p.y);
  }
  private updateFocus(): void {
    const p = this.player;
    this.focus = null;
    if (this.actLeft > 0 || p.aim) return;
    if (p.hiddenIn) {
      const obj = this.room.objects.find((o) => o.id === p.hiddenIn);
      // Behind the title the player is out of the room altogether.
      if (obj) this.focus = { obj, text: 'Get out', ok: true, act: () => this.leaveHiding() };
      return;
    }
    const v = DIR_VEC[p.dir];
    let best = Infinity;
    for (const o of this.room.objects) {
      const d = this.distTo(o);
      if (d > PLAYER.reach) continue;
      const f = this.describe(o);
      if (!f) continue;
      const r = footprint(o), cx = (r.x + r.w / 2) * TILE - p.x, cy = (r.y + r.h / 2) * TILE - p.y, c = Math.hypot(cx, cy) || 1;
      const score = d + (1 - (cx * v.x + cy * v.y) / c) * 7 + (o.kind === 'pickup' || (o.kind === 'log' && !this.state.logs.includes(o.log)) ? -5 : 0);
      if (score < best) { best = score; this.focus = { obj: o, ...f }; }
    }
  }
  private no(o: RoomObject, text: string): Omit<Focus, 'obj'> {
    return { text, ok: false, act: () => { this.act('use', 0.2); this.emit({ type: 'denied', id: o.id, text }); } };
  }
  private yes(text: string, act: () => void, time = 0.22): Omit<Focus, 'obj'> {
    return { text, ok: true, act: () => this.act('use', time, act) };
  }
  /** Which side of a door the player is on. */
  private sideOf(o: DoorObj | MaglockObj): Dir {
    const p = this.player, cx = (o.x + o.w / 2) * TILE, cy = (o.y + o.h / 2) * TILE;
    return o.axis === 'h' ? (p.y < cy ? 'n' : 's') : p.x < cx ? 'w' : 'e';
  }
  private describe(o: RoomObject): Omit<Focus, 'obj'> | null {
    const s = this.state;
    switch (o.kind) {
      case 'door': return this.describeDoor(o);
      case 'panel': return this.yes('Use power panel', () => {
        if (!this.state.escape) this.checkpoint();
        this.emit({ type: 'open', overlay: 'panel', id: o.id });
      }, 0.15);
      case 'terminal':
        if (this.terminal(o.id).solved) return null;
        return this.zoneOn(o.zone) ? this.yes('Use terminal', () => this.emit({ type: 'open', overlay: 'terminal', id: o.id }), 0.15) : this.no(o, this.unlit(o.zone));
      case 'switch': return this.describeSwitch(o);
      case 'machine':
        if (this.running.has(o.id)) return null;
        return this.zoneOn(o.zone) ? this.yes('Run machine', () => {
          this.running.set(o.id, 6.99);
          this.emit({ type: 'machine', id: o.id, on: true });
          this.noise((o.x + o.w / 2) * TILE, (o.y + o.h / 2) * TILE, NOISE.machine, 'machine');
        }) : this.no(o, this.unlit(o.zone));
      case 'pickup': {
        if (s.taken.includes(o.id)) return null;
        const name = ITEMS[o.item].name;
        return this.yes(`Take ${name.charAt(0).toLowerCase() === 'k' ? name : name.toLowerCase()}`, () => {
          s.taken.push(o.id);
          if (o.item === 'bolts') s.bolts = PLAYER.maxBolts; else s.items.push(o.item);
          this.emit({ type: 'pickup', item: o.item, text: name });
          if (o.item !== 'bolts') this.keep = true;
        });
      }
      case 'bin':
        if (s.bolts >= PLAYER.maxBolts) return null;
        return this.yes('Take bolts', () => { s.bolts = PLAYER.maxBolts; this.emit({ type: 'pickup', item: 'bolts', text: ITEMS.bolts.name }); });
      case 'log':
        return this.yes('Read', () => {
          if (!s.logs.includes(o.log)) s.logs.push(o.log);
          this.emit({ type: 'open', overlay: 'log', id: o.log });
        }, 0.15);
      case 'hide': return this.yes('Hide', () => this.enterHiding(o), 0.3);
      case 'duct':
        if (!ductOpens(o, s)) return this.no(o, `Fan is running: ${zoneName(o.fanZone!)}`);
        return { text: 'Crawl in', ok: true, act: () => {
          this.emit({ type: 'duct', id: o.id });
          this.act('crawl', 0.6, () => {
            if (o.to.room !== s.room) { this.over = 'room'; this.emit({ type: 'room', to: o.to.room, spawn: `duct:${o.to.duct}` }); return; }
            const other = this.room.objects.find((x) => x.id === o.to.duct);
            if (other?.kind !== 'duct') return;
            const v = DIR_VEC[other.face];
            let tx = other.x + v.x, ty = other.y + v.y;
            while (this.grid.solid(tx, ty) && this.grid.inside(tx, ty)) { tx += v.x; ty += v.y; }
            Object.assign(this.player, { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, dir: other.face });
          });
        } };
      case 'hatch': {
        if (s.room === 'lab' && !this.has('hatch')) return this.no(o, 'Bolted from the other side');
        return this.yes(s.room === 'lab' ? 'Climb up' : 'Climb down', () => {
          this.setFlag('hatch');
          this.over = 'room'; this.emit({ type: 'room', to: o.to.room, spawn: o.to.spawn });
        }, 0.5);
      }
      case 'container': return this.has('crane') ? null : this.no(o, 'Too heavy. Needs the crane');
      case 'maglock': return this.gates.get(o.id)!.closed ? this.no(o, `Held shut by power: ${o.zones.filter((z) => s.zones[z]).map(zoneName).join(', ')}`) : null;
      default: return null;
    }
  }
  private describeDoor(o: DoorObj): Omit<Focus, 'obj'> | null {
    const s = this.state, d = this.doors.get(o.id)!;
    if (o.zone === null) {
      return this.yes(d.want ? 'Close' : 'Open', () => {
        if (d.want && !this.clear(o)) return;
        d.want = !d.want;
        s.openDoors = d.want ? [...s.openDoors, o.id] : s.openDoors.filter((id) => id !== o.id);
        this.emit({ type: 'door', id: o.id, open: d.want, manual: true });
        this.noise((o.x + o.w / 2) * TILE, (o.y + o.h / 2) * TILE, NOISE.manualDoor, 'door');
      });
    }
    if (s.wedgedDoor === o.id) return this.yes('Take door wedge', () => { s.wedgedDoor = null; s.items.push('wedge'); d.timer = 1; this.emit({ type: 'pickup', item: 'wedge', text: ITEMS.wedge.name }); });
    if (d.open > 0.6) {
      if (o.crossRoom || !s.items.includes('wedge')) return null;
      return this.yes('Wedge door open', () => {
        s.items = s.items.filter((i) => i !== 'wedge'); s.wedgedDoor = o.id; d.want = true; d.open = 1;
        if (d.blocked) { d.blocked = false; this.grid.block(o, false); }
        this.emit({ type: 'wedge', id: o.id });
      }, 0.3);
    }
    switch (doorOpens(o, s, this.sideOf(o))) {
      case 'unpowered': return this.no(o, this.unlit(o.zone));
      case 'card': return this.no(o, `Needs ${ITEMS[o.card!].name}`);
      case 'code': return this.yes('Enter code', () => this.emit({ type: 'open', overlay: 'keypad', id: o.id }), 0.1);
      default: return this.yes('Open', () => this.openDoor(d), 0.12);
    }
  }
  /** No panel feeds the Lift Lobby until the reactor runs, so naming the zone would send the player looking for it. */
  private unlit(z: ZoneId | null): string { return z === 'lobby' && !this.has('restarted') ? 'No power until the reactor runs' : `No power: ${zoneName(z!)}`; }
  private describeSwitch(o: SwitchObj): Omit<Focus, 'obj'> | null {
    const s = this.state, at = { x: (o.x + 0.5) * TILE, y: (o.y + 0.5) * TILE };
    const loud = (r: number, source: 'valve' | 'crane', times: number) => { for (let i = 0; i < times; i++) this.pulses.push({ ...at, r, source, at: this.time + i * 1.1 }); };
    const fire = (flag: Flag) => { this.emit({ type: 'switch', id: o.id, action: o.action }); this.setFlag(flag); };
    if (!this.zoneOn(o.zone)) return o.action === 'reactor' && this.has('restarted') ? null : this.no(o, o.action === 'crane' ? `The crane has no power: ${zoneName(o.zone!)}` : this.unlit(o.zone));
    switch (o.action) {
      case 'crane': return this.has('crane') ? null : this.yes('Run the crane', () => { fire('crane'); loud(NOISE.crane, 'crane', 5); }, 0.35);
      case 'valve1': case 'valve2': case 'valve3': {
        const flag = o.action;
        if (this.has(flag)) return null;
        return this.yes('Turn valve', () => {
          fire(flag); loud(NOISE.valve, 'valve', 2);
          if (this.has('valve1') && this.has('valve2') && this.has('valve3')) this.setFlag('primed');
        }, 0.9);
      }
      case 'reactor':
        if (this.has('restarted')) return null;
        if (!this.has('primed')) return this.no(o, 'Pumps are not primed');
        if (!s.zones.cold) return this.no(o, 'No coolant: light the Cold Store');
        return this.yes('Start the reactor', () => { fire('restarted'); this.beginEscape(); }, 0.6);
      case 'liftCall':
        if (this.has('liftCalled')) return null;
        if (!s.escape) return this.no(o, 'The lift needs the reactor');
        return this.yes('Call the lift', () => { fire('liftCalled'); this.liftWait = ESCAPE.liftTime; });
    }
  }
  private use(): void { this.focus?.act(); this.focus = null; }

  private enterHiding(o: HideObj): void {
    this.player.hiddenIn = o.id;
    this.emit({ type: 'hide', id: o.id, entered: true });
    for (const d of this.drones) d.sawHide = d.sees && d.mood === 'chase' ? o.id : null;
  }
  /** Begin lying in a hiding place, without a sound. */
  wakeIn(id: string): void { this.player.hiddenIn = id; }
  private leaveHiding(): void {
    const id = this.player.hiddenIn!;
    this.player.hiddenIn = null;
    for (const d of this.drones) d.sawHide = null;
    this.emit({ type: 'hide', id, entered: false });
    this.act('use', 0.2);
  }

  // ------------------------------------------------------------------ power

  private setZone(z: ZoneId, on: boolean): void {
    if (this.state.zones[z] === on) return;
    this.state.zones[z] = on;
    this.since[z] = 0;
    this.litOrder = this.litOrder.filter((x) => x !== z);
    if (on) this.litOrder.push(z);
    this.emit({ type: 'zone', zone: z, on });
  }
  private panelDef(id: string): PanelObj { return this.room.objects.find((o): o is PanelObj => o.id === id && o.kind === 'panel')!; }
  private panelScope(def: PanelObj): { zones: ZoneId[]; feeds: number } {
    return this.has('linked')
      ? { zones: ZONE_IDS, feeds: FEEDS_LINKED + (this.state.items.includes('fuse') ? 1 : 0) }
      : { zones: PANEL_GROUPS[def.group], feeds: PANEL_GROUPS[def.group].length ? FEEDS_UNLINKED : 0 };
  }
  /** The doors out of this room that a zone runs, e.g. "Storage door". */
  private runs(z: ZoneId): string {
    // Until the container is out of the way, the crane is what matters most.
    if (!this.has('crane') && this.room.objects.some((o) => o.kind === 'switch' && o.action === 'crane' && o.zone === z)) return 'crane';
    const exits = this.room.objects.filter((o) => o.kind === 'exit');
    return this.room.objects.flatMap((o) => {
      if (o.kind !== 'door' || !o.crossRoom || o.zone !== z) return [];
      const out = [...exits].sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[0];
      return out ? [`${ROOM_NAMES[out.to]} door`] : [];
    }).join(', ');
  }
  private wakes(z: ZoneId): string {
    let orderlies = 0, cams = 0;
    for (const r of Object.values(this.rooms)) {
      orderlies += r.drones.filter((d) => d.type === 'orderly' && d.zone === z && (!d.escapeOnly || this.state.escape)).length;
      cams += r.cameras.filter((c) => c.zone === z).length;
    }
    const lasers = !this.has('laser') && !this.has('restarted') && Object.values(this.rooms).some((r) => r.objects.some((o) => o.kind === 'laser' && o.zone === z));
    return [orderlies ? `${orderlies} Orderl${orderlies === 1 ? 'y' : 'ies'}` : '', cams ? `${cams} camera${cams === 1 ? '' : 's'}` : '', lasers ? 'lasers' : ''].filter(Boolean).join(', ');
  }
  panel(id: string): PanelView {
    const def = this.panelDef(id), s = this.state, scope = this.panelScope(def);
    const mode = s.escape ? (s.escape.usedPanels.includes(id) ? 'spent' : 'blackout') : scope.zones.length ? 'route' : 'dead';
    const zones = s.escape ? ZONE_IDS : scope.zones, used = zones.filter((z) => s.zones[z]).length;
    const oldest = used >= scope.feeds ? this.litOrder.find((z) => zones.includes(z)) : undefined;
    return {
      id, mode, sheds: oldest ? zoneName(oldest) : null, title: this.has('linked') ? 'Site power' : `${ROOM_NAMES[this.room.id]} power`,
      feeds: scope.feeds, used,
      zones: ZONES.filter((z) => zones.includes(z.id)).map((z) => ({ ...z, on: s.zones[z.id], wakes: this.wakes(z.id), runs: this.runs(z.id), here: z.room === this.room.id })),
      canShutDown: this.room.id === 'lift' && this.has('liftHere') && s.logs.length >= LOGS_FOR_BLACKOUT,
    };
  }
  toggleZone(panelId: string, z: ZoneId): boolean {
    const v = this.panel(panelId), s = this.state;
    if (this.over || !v.zones.some((x) => x.id === z)) return false;
    if (v.mode === 'blackout') {
      if (!s.zones[z]) return false;
      s.escape!.usedPanels.push(panelId);
      this.blackouts.push({ zone: z, left: POWER.blackout });
      this.setZone(z, false);
      return true;
    }
    if (v.mode !== 'route') return false;
    if (s.zones[z]) { this.setZone(z, false); this.checkpoint(); return true; }
    if (v.used >= v.feeds) {
      const oldest = this.litOrder.find((x) => v.zones.some((q) => q.id === x));
      if (oldest) this.setZone(oldest, false);
    }
    this.setZone(z, true);
    this.checkpoint();
    return true;
  }
  private beginEscape(): void {
    const s = this.state;
    s.escape = { remaining: ESCAPE.time + (this.opts.relaxed ? ESCAPE.relaxedExtra : 0), usedPanels: [] };
    for (const z of ZONE_IDS) this.setZone(z, true);
    for (const d of this.room.drones) if (d.escapeOnly) this.drones.push(new Drone(d, false));
    const at = { x: this.player.x, y: this.player.y, dir: this.player.dir };
    const snap = clone(s); snap.at = at;
    this.save = { checkpoint: snap, escapeStart: clone(snap) };
    this.opts.onSave?.(this.save);
    this.emit({ type: 'checkpoint' });
  }

  // ------------------------------------------------------------------ terminals and keypads

  terminal(objId: string): { terminal: TerminalId; title: string; board: Board; turns: number[]; solved: boolean } {
    const t = (this.room.objects.find((o) => o.id === objId) as TerminalObj).terminal, board = BOARDS[t];
    const saved = this.state.boards[t];
    const turns = saved && saved.length === board.start.length ? saved : [...board.start];
    const flag = ({ laser: 'laser', grid: 'linked', pump: 'primed' } as const)[t];
    return { terminal: t, title: { laser: 'Lasers', grid: 'Power grid', pump: 'Pumps' }[t], board, turns, solved: this.has(flag) || isSolved(board, turns) };
  }
  turnTile(objId: string, i: number): void {
    const t = this.terminal(objId), kind = t.board.kinds[i];
    if (this.over || t.solved || !kind || kind === 'empty' || kind === 'source' || kind === 'sink') return;
    const obj = this.room.objects.find((o) => o.id === objId) as TerminalObj;
    if (!this.zoneOn(obj.zone)) return;
    const turns = [...t.turns];
    turns[i] = (turns[i] + 1) % 4;
    this.state.boards[t.terminal] = turns;
    if (isSolved(t.board, turns)) this.setFlag(({ laser: 'laser', grid: 'linked', pump: 'primed' } as const)[t.terminal]);
  }
  keypad(doorId: string): { title: string; code: string; known: boolean } {
    const o = this.doors.get(doorId)!.def;
    return { title: 'Security stair', code: CODES[o.code!], known: this.state.logs.includes(o.code!) };
  }
  tryCode(doorId: string, code: string): boolean {
    const d = this.doors.get(doorId);
    if (!d || this.over || !this.zoneOn(d.def.zone) || code !== CODES[d.def.code!]) return false;
    // Knowing the code without the log is allowed: remember it so the door stays usable.
    if (!this.state.logs.includes(d.def.code!)) this.codeKnown.add(doorId);
    this.openDoor(d);
    return true;
  }
  private codeKnown = new Set<string>();

  // ------------------------------------------------------------------ for the views

  objState(id: string): ObjState {
    const o = this.room.objects.find((x) => x.id === id), s = this.state;
    const st: ObjState = { open: 0, powered: true, active: false, used: false, locked: false, occupied: false, focus: this.focus?.obj.id === id };
    if (!o) return st;
    switch (o.kind) {
      case 'door': {
        st.open = this.doors.get(id)!.open; st.powered = this.zoneOn(o.zone); st.occupied = s.wedgedDoor === id;
        st.locked = (!!o.card && !s.items.includes(o.card)) || (!!o.code && !s.logs.includes(o.code) && !this.codeKnown.has(id));
        break;
      }
      case 'maglock': case 'laser': case 'container': case 'lift': {
        const g = this.gates.get(id)!;
        st.open = g.open; st.active = o.kind === 'laser' ? g.closed : g.open > 0 && g.open < 1;
        if (o.kind === 'laser') st.powered = s.zones[o.zone];
        if (o.kind === 'lift') { st.powered = this.has('restarted'); st.used = this.has('liftCalled'); }
        break;
      }
      case 'panel': st.powered = this.panelScope(o).zones.length > 0; st.used = s.escape?.usedPanels.includes(id) ?? false; break;
      case 'terminal': st.powered = this.zoneOn(o.zone); st.used = this.terminal(id).solved; st.active = st.powered && !st.used; break;
      case 'switch': {
        const flag = ({ crane: 'crane', valve1: 'valve1', valve2: 'valve2', valve3: 'valve3', reactor: 'restarted', liftCall: 'liftCalled' } as const)[o.action];
        st.powered = this.zoneOn(o.zone); st.used = this.has(flag);
        st.active = o.action === 'reactor' ? st.powered && this.has('primed') && s.zones.cold && !st.used : o.action === 'liftCall' ? st.powered && s.escape !== null && !st.used : st.powered && !st.used;
        break;
      }
      case 'machine': st.powered = this.zoneOn(o.zone); st.active = this.running.has(id); break;
      case 'pickup': st.used = s.taken.includes(id); break;
      case 'log': st.used = s.logs.includes(o.log); break;
      case 'hide': st.occupied = this.player.hiddenIn === id; st.open = st.occupied ? 0 : 0; break;
      case 'duct': st.active = !ductOpens(o, s); break;
      case 'hatch': st.used = this.has('hatch'); st.open = this.has('hatch') ? 1 : 0; break;
      default: break;
    }
    return st;
  }
  /** The most alert thing in the room, for the HUD and music. */
  threat(): { mood: Drone['mood']; awareness: number } {
    const rank = { patrol: 0, return: 1, search: 2, suspicious: 3, chase: 4 } as const;
    let mood: Drone['mood'] = 'patrol', awareness = 0;
    for (const d of this.drones) if (d.active) { if (rank[d.mood] > rank[mood]) mood = d.mood; awareness = Math.max(awareness, d.awareness); }
    for (const c of this.cameras) awareness = Math.max(awareness, c.awareness);
    return { mood, awareness };
  }
  hud(): Omit<HudView, 'prompt'> & { prompt: { text: string; ok: boolean; x: number; y: number } | null } {
    const p = this.player, s = this.state, t = this.threat();
    let prompt = null;
    if (this.focus) {
      const r = footprint(this.focus.obj);
      const high = this.focus.obj.kind === 'door' || this.focus.obj.kind === 'hide' || this.focus.obj.kind === 'panel' || this.focus.obj.kind === 'terminal' ? 14 : 6;
      prompt = { text: this.focus.text, ok: this.focus.ok, x: (r.x + r.w / 2) * TILE, y: Math.min(r.y * TILE, p.y - 24) - high };
    }
    return {
      lit: p.lit, light: p.light, noise: p.noise, move: p.move, hidden: p.hiddenIn !== null, bolts: s.bolts, items: s.items, wedgePlaced: s.wedgedDoor !== null,
      objective: objective(s), prompt, mood: t.mood, awareness: t.awareness, alarm: this.alarm !== null,
      timer: s.escape && this.liftWait === null && !this.has('liftHere') ? s.escape.remaining : null, lift: this.liftWait,
    };
  }
}
