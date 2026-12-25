// Every actor drawing on one page, for judging by eye. ?page=player | drones | motion | room
// The room page is the real simulation, scenery and light, played with the default keys: ?page=room&room=lab&zones=test,ward&x=20&y=12
import Phaser from 'phaser';
import { ACTOR_TEX, DIRS, FACINGS, PLAYER_ANIMS, PLAYER_FEET, PLAYER_H, bakeActors, type PlayerAnim } from '../src/art/actors';
import { PALETTE } from '../src/art/palette';
import { DEPTH } from '../src/contracts';
import { TILE, VIEW_H, VIEW_W, type BoltSim, type CameraSim, type Dir, type DroneMood, type DroneSim, type MoveMode, type PlayerSim, type RoomDef } from '../src/core/types';
import { ActorsView } from '../src/entities/actors';

const query = new URLSearchParams(location.search);
const page = query.get('page') ?? 'player';
const ZOOM = 3;

function tag(text: string, x: number, y: number): void {
  const el = document.createElement('div');
  el.className = 'tag';
  el.textContent = text;
  el.style.left = `${x * ZOOM}px`;
  el.style.top = `${y * ZOOM}px`;
  document.body.append(el);
}

const room: RoomDef = {
  id: 'lab', name: 'Test', grid: [], zones: [], spawns: {}, decor: [], drones: [], cameras: [], lights: [],
  objects: [{ kind: 'hide', style: 'locker', id: 'locker', x: 21, y: 9 }],
};
const still = (o: Partial<PlayerSim>): PlayerSim => ({ x: -100, y: -100, dir: 's', move: 'idle', act: null, hiddenIn: null, light: 1, lit: true, noise: 0, aim: null, ...o });
const drone = (id: string, type: DroneSim['type'], x: number, y: number, o: Partial<DroneSim> = {}): DroneSim =>
  ({ id, type, x, y, facing: Math.PI / 2, mood: 'patrol', awareness: 0, awake: 1, speed: 0, cone: [], coneDark: [], ...o });

function floor(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(DEPTH.floor);
  g.fillStyle(PALETTE.navy).fillRect(0, 0, VIEW_W, VIEW_H);
  for (let y = 0; y < VIEW_H; y += 16) for (let x = 0; x < VIEW_W; x += 16) {
    g.fillStyle((x + y) % 32 ? PALETTE.coal : PALETTE.navy).fillRect(x, y, 16, 16);
    g.fillStyle(PALETTE.black).fillRect(x, y + 15, 16, 1).fillRect(x + 15, y, 1, 16);
  }
}

class Page extends Phaser.Scene {
  private tick: (time: number, dt: number) => void = () => {};
  private clock = Number(query.get('at') ?? 0);
  create(): void {
    const t0 = performance.now();
    bakeActors(this);
    console.log(`baked in ${Math.round(performance.now() - t0)} ms`);
    floor(this);
    if (page === 'room') { void this.live(); return; }
    this.tick = page === 'drones' ? this.drones() : page === 'motion' ? this.motion() : this.player();
  }
  override update(_t: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.clock += dt;
    this.tick(this.clock, dt);
  }

  private async live(): Promise<void> {
    const [{ World, NO_INPUT }, { newState }, { ROOMS }, { DEFAULTS }, { RoomView }, { LightView }, { bakeEnvironment }] = await Promise.all([
      import('../src/core/world'), import('../src/core/state'), import('../src/content/rooms'), import('../src/core/settings'),
      import('../src/entities/RoomView'), import('../src/render/LightView'), import('../src/art/tiles'),
    ]);
    bakeEnvironment(this);
    const state = newState();
    state.room = (query.get('room') as RoomDef['id'] | null) ?? 'lab';
    for (const z of Object.keys(state.zones) as (keyof typeof state.zones)[]) if (query.has('zones')) state.zones[z] = query.get('zones')!.split(',').includes(z);
    state.items = ['card1', 'card2']; state.bolts = 3; state.flags = ['linked'];
    const spawn = Object.values(ROOMS[state.room].spawns)[0];
    state.at = { x: (Number(query.get('x') ?? spawn.x) + 0.5) * TILE, y: (Number(query.get('y') ?? spawn.y) + 0.5) * TILE, dir: 's' };
    const world = new World(ROOMS, { checkpoint: state, escapeStart: null });
    const def = world.room, views = [new RoomView(this, def), new ActorsView(this, def)] as const, light = new LightView(this, def, DEFAULTS);
    const held = new Set<string>();
    let use = false;
    window.addEventListener('keydown', (e) => { held.add(e.code); if (e.code === 'KeyE' && !e.repeat) use = true; });
    window.addEventListener('keyup', (e) => held.delete(e.code));
    const on = (...k: string[]) => k.some((c) => held.has(c)) ? 1 : 0;
    Object.assign(window, { world });
    this.tick = (_time, dt) => {
      world.step({ ...NO_INPUT, mx: on('KeyD') - on('KeyA'), my: on('KeyS') - on('KeyW'), run: !!on('ShiftLeft'), sneak: !!on('Space'), throwing: !!on('KeyQ'), use }, dt);
      use = false;
      world.drain();
      const { time, player, drones, cameras, bolts, grid } = world, zones = world.state.zones;
      this.cameras.main.setScroll(Math.round(player.x - VIEW_W / 2), Math.round(player.y - VIEW_H / 2));
      views[0].update({ time, dt, zones, obj: (id) => world.objState(id) });
      views[1].update({ time, dt, player, drones, cameras, bolts });
      light.update({ time, dt, zones, since: world.since, grid, gridVersion: grid.version, player, drones, cameras, alarm: world.alarm?.zone ?? null, escape: world.state.escape !== null, pulse: 0.5 });
    };
  }

  private player(): (time: number, dt: number) => void {
    const fps: Record<PlayerAnim, number> = { idle: 2, sneak: 40 / 3, walk: 70 / 3, run: 110 / 4.4, use: 6, throw: 8, hide: 8, caught: 7, crawl: 7 };
    const cells: { img: Phaser.GameObjects.Image; anim: PlayerAnim; dir: Dir }[] = [];
    (Object.keys(PLAYER_ANIMS) as PlayerAnim[]).forEach((anim, c) => {
      tag(anim, 12 + c * 51, 4);
      DIRS.forEach((dir, r) => {
        const x = 26 + c * 51, y = 42 + r * 42;
        this.add.image(x, y - 1, ACTOR_TEX.bits, 'shadow/player').setDepth(DEPTH.contactShadow);
        cells.push({ img: this.add.image(x, y, ACTOR_TEX.player, `${anim}/${dir}/0`).setOrigin(0.5, PLAYER_FEET / PLAYER_H).setDepth(DEPTH.stand), anim, dir });
      });
    });
    tag('walk, frame by frame', 12, 186);
    for (let i = 0; i < 8; i++) {
      this.add.image(26 + i * 27, 224, ACTOR_TEX.player, `walk/s/${i}`).setOrigin(0.5, PLAYER_FEET / PLAYER_H).setDepth(20);
      this.add.image(26 + i * 27, 258, ACTOR_TEX.player, `walk/e/${i}`).setOrigin(0.5, PLAYER_FEET / PLAYER_H).setDepth(20);
      this.add.image(258 + i * 28, 224, ACTOR_TEX.player, `run/s/${i}`).setOrigin(0.5, PLAYER_FEET / PLAYER_H).setDepth(20);
      this.add.image(258 + i * 28, 258, ACTOR_TEX.player, `run/e/${i}`).setOrigin(0.5, PLAYER_FEET / PLAYER_H).setDepth(20);
    }
    return (time) => {
      for (const c of cells) {
        const n = PLAYER_ANIMS[c.anim], once = ['use', 'throw', 'hide', 'caught'].includes(c.anim);
        const i = Math.floor(time * fps[c.anim]) % (once ? n + 4 : n);
        c.img.setFrame(`${c.anim}/${c.dir}/${Math.min(i, n - 1)}`);
      }
    };
  }

  private drones(): (time: number, dt: number) => void {
    const view = new ActorsView(this, room);
    const list: DroneSim[] = [];
    const moods: [DroneMood, number][] = [['patrol', 0], ['patrol', 0.22], ['suspicious', 0.5], ['search', 0.4], ['chase', 1], ['return', 0]];
    (['orderly', 'porter'] as const).forEach((type, r) => {
      moods.forEach(([mood, awareness], c) => {
        if (!r) tag(awareness === 0.22 ? 'noticing' : mood, 14 + c * 48, 4);
        list.push(drone(`${type}-${mood}-${awareness}`, type, 28 + c * 48, 50 + r * 44, { mood, awareness, speed: mood === 'chase' ? 60 : 0 }));
      });
      for (let f = 0; f < FACINGS; f += 2) {
        list.push(drone(`${type}-turn-${f}`, type, 22 + (f / 2) * 36, 140 + r * 38, { facing: (f / FACINGS) * Math.PI * 2, mood: r ? 'patrol' : f % 4 ? 'chase' : 'patrol' }));
      }
    });
    tag('banking', 310, 4);
    const spin = [drone('spin-o', 'orderly', 326, 50, { mood: 'chase', speed: 60 }), drone('spin-p', 'porter', 326, 94)];
    tag('wake and land', 370, 4);
    const waking = [drone('wake-o', 'orderly', 392, 50, { awake: 0 }), drone('wake-p', 'porter', 392, 94, { awake: 0 })];
    const steps = [0, 0.2, 0.45, 0.65, 0.9].map((awake, i) => drone(`step-${i}`, 'orderly', 26 + i * 38, 220, { awake, facing: 0.9 }));
    tag('landed to flying', 14, 190);
    list.push(...spin, ...waking, ...steps);
    tag('cameras: off, calm, wary, seen, sweeping', 230, 190);
    const cam = (id: string, x: number, o: Partial<CameraSim>): CameraSim => ({ id, x, y: 212, facing: Math.PI / 2, on: true, seeing: false, awareness: 0, cone: [], coneDark: [], ...o });
    const cameras = [cam('c0', 240, { on: false }), cam('c1', 264, {}), cam('c2', 288, { awareness: 0.4 }), cam('c3', 312, { seeing: true, awareness: 1 }), cam('c4', 340, {}), cam('c5', 368, { facing: 0 }), cam('c6', 392, { facing: Math.PI })];
    const bolts: BoltSim[] = [{ x: 0, y: 252, z: 0, spin: 0 }, { x: 60, y: 252, z: 0, spin: 2 }];
    return (time, dt) => {
      spin.forEach((d) => { d.facing += dt * 1.8 * Math.sign(Math.sin(time * 0.7)); });
      waking.forEach((d) => { const t = time % 6; d.awake = t < 3 ? t / 3 : t < 4.4 ? 1 : Math.max(0, Math.min(0.999, 1 - (t - 4.4))); });
      cameras[4].facing = Math.PI / 2 + Math.sin(time) * 1.1;
      const k = (time % 1.4) / 1.4;
      Object.assign(bolts[0], { x: 240 + 180 * k, z: 14 * (1 - k) + Math.sin(k * Math.PI) * 28, spin: time * 14 });
      bolts[1].x = 440; bolts[1].spin = Math.floor(time * 3) * 0.8;
      view.update({ time, dt, player: still({}), drones: list, cameras, bolts });
    };
  }

  private motion(): (time: number, dt: number) => void {
    const view = new ActorsView(this, room);
    // a locker to climb into
    this.add.graphics().setDepth(DEPTH.stand + 158).fillStyle(PALETTE.slate).fillRect(336, 130, 16, 30).fillStyle(PALETTE.navy).fillRect(338, 133, 12, 25);
    const p = still({ x: 40, y: 200 });
    // walk, sneak, run, then throw, use, hide, get caught
    const path: [number, number, MoveMode][] = [[160, 200, 'walk'], [160, 240, 'walk'], [60, 240, 'sneak'], [60, 200, 'sneak'], [200, 200, 'run'], [300, 200, 'run'], [300, 60, 'run'], [200, 60, 'walk'], [200, 100, 'run'], [326, 158, 'walk']];
    const SPEED = { idle: 0, sneak: 40, walk: 70, run: 110 };
    let leg = 0, wait = 0, script = 0;
    const bolts: (BoltSim & { t: number })[] = [];
    const o1 = drone('o1', 'orderly', 100, 90, { facing: 0 }), o2 = drone('o2', 'orderly', 420, 60), p1 = drone('p1', 'porter', 380, 230);
    const drones = [o1, o2, p1];
    const circle = (d: DroneSim, cx: number, cy: number, rx: number, ry: number, speed: number, time: number, dt: number) => {
      const a = (time * speed) / ((rx + ry) / 2);
      const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      d.facing = Math.atan2(y - d.y, x - d.x); d.speed = speed; d.x = x; d.y = y; void dt;
    };
    return (time, dt) => {
      p.act = null; p.aim = null; p.move = 'idle';
      if (wait > 0) wait -= dt;
      else if (leg < path.length) {
        const [x, y, mode] = path[leg], dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy), s = SPEED[mode] * dt;
        if (d <= s) { p.x = x; p.y = y; leg++; if (leg % 3 === 0) wait = 1; } else {
          p.x += (dx / d) * s; p.y += (dy / d) * s; p.move = mode;
          p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : dy > 0 ? 's' : 'n';
        }
      } else {
        script += dt;
        if (script < 0.5) p.dir = 'n';
        else if (script < 1) p.act = 'use';
        else if (script < 1.4) p.dir = 'w';
        else if (script < 2.4) p.aim = { x: p.x - 60 - (script - 1.4) * 60, y: p.y + 20 };
        else if (script < 2.72) { p.act = 'throw'; if (!bolts.length) bolts.push({ x: p.x, y: p.y, z: 14, spin: 0, t: -0.12 }); }
        else if (script < 3.6) p.dir = 'e';
        else if (script < 5) p.hiddenIn = 'locker';
        else if (script < 6) { if (p.hiddenIn) { p.hiddenIn = null; } }
        else if (script < 7.6) p.act = 'caught';
        else { leg = 0; script = 0; p.x = 40; p.y = 200; }
      }
      for (const b of bolts) { b.t += dt; const k = Math.max(0, Math.min(1, b.t / 0.6)); b.x = 326 - 120 * k; b.y = 158 + 20 * k; b.z = 14 * (1 - k) + Math.sin(k * Math.PI) * 24; b.spin = b.t * 14; }
      if (bolts[0]?.t > 0.6) bolts.length = 0;
      circle(o1, 110, 110, 70, 36, 45, time, dt);
      const m = time % 16;
      o2.mood = m < 4 ? 'patrol' : m < 7 ? 'suspicious' : m < 10 ? 'search' : m < 14 ? 'chase' : 'return';
      o2.awareness = m < 4 ? Math.max(0, m - 2) * 0.17 : m < 7 ? 0.35 + (m - 4) * 0.1 : m < 14 ? 1 : 0;
      if (o2.mood === 'suspicious') o2.facing = 2.2; else if (o2.mood === 'search') o2.facing = 2.2 + Math.sin(time * 2) * 1.2;
      else circle(o2, 420, 80, 36, 30, o2.mood === 'chase' ? 95 : 45, time, dt);
      circle(p1, 400, 220, 50, 26, 28, time, dt);
      view.update({ time, dt, player: p, drones, cameras: [], bolts });
    };
  }
}

const game = new Phaser.Game({
  type: Phaser.WEBGL, parent: 'game', width: VIEW_W, height: VIEW_H, zoom: ZOOM, pixelArt: true, roundPixels: true, backgroundColor: PALETTE.ink,
  scene: Page, audio: { noAudio: true }, banner: false,
});
(window as unknown as { game: Phaser.Game }).game = game;
