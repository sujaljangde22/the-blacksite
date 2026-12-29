import Phaser from 'phaser';
import type { AppApi, DroneVoice, SceneData, SfxId, UiGame } from '../contracts';
import { TILE, VIEW_H, VIEW_W, type Flag, type GameEvent, type GameState, type SwitchObj, type ZoneId } from '../core/types';
import { NO_INPUT, World, type PlayerInput } from '../core/world';
import { clearSave, loadSave, newState, storeSave, type SaveFile } from '../core/state';
import { ROOMS } from '../content/rooms';
import { ROOM_NAMES, ZONES, zoneName } from '../content/zones';
import { keyLabel, type Action } from '../core/settings';
import { RoomView } from '../entities/RoomView';
import { ActorsView } from '../entities/actors';
import { LightView } from '../render/LightView';
import { Fx } from '../render/Fx';
import type { Keys } from '../input/Keys';
import type { Hud } from './Hud';

export interface GameStart { mode: 'new' | 'continue' | 'attract' }
type Overlay = 'intro' | 'panel' | 'terminal' | 'keypad' | 'wrist' | 'pause' | 'caught' | 'gameover';
/** While these are open the world stands still. */
const FREEZES = new Set<Overlay>(['intro', 'wrist', 'pause', 'caught', 'gameover']);

const FLAG_TOAST: Partial<Record<Flag, string>> = {
  linked: 'Grid linked. Every panel now controls the whole site',
  laser: 'Corridor lasers off',
  crane: 'The container is moving',
  primed: 'Pumps primed',
  hatch: 'Hatch open. It leads to the Laboratory',
};

/** Runs the world and shows it. All rules live in core/world.ts. */
export class Game extends Phaser.Scene implements UiGame {
  world!: World;
  private app!: AppApi;
  private keys!: Keys;
  private mode: GameStart['mode'] = 'new';
  private views: { room: RoomView; actors: ActorsView; light: LightView; fx: Fx } | null = null;
  overlay: Overlay | null = null;
  /** True while a shutter or the grab is playing. */
  busy = false;
  private camX = 0;
  private camY = 0;
  private hints = new Set<string>();
  private attractClock = 0;
  /** False when the browser refused to store the last save. */
  private saved = true;
  /** Play time of the next tremor during the escape. */
  private nextTremor = 0;

  constructor() { super('game'); }
  get state(): GameState { return this.world.state; }

  create(data: GameStart): void {
    this.app = this.registry.get('app') as AppApi;
    this.keys = this.registry.get('keys') as Keys;
    this.mode = data.mode;
    this.overlay = null; this.busy = false; this.views = null; this.attractClock = 0;
    this.hints.clear();
    const settings = this.app.settings;
    // Read live, so changing it from the pause menu counts straight away.
    const opts = { get relaxed() { return settings.senses === 'relaxed'; }, onSave: this.mode === 'attract' ? undefined : (f: SaveFile) => { this.saved = storeSave(f); } };
    const save = this.mode === 'continue' ? loadSave() : null;
    this.world = new World(ROOMS, save ?? { fresh: newState() }, opts);
    this.seasoned = this.state.visited.length > 2;
    this.registry.set('ui', this);
    this.keys.clear();
    if (this.mode === 'new') this.world.wakeIn('hide-ward-gurney');
    this.buildViews();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.tearDown, this);

    if (this.mode === 'attract') {
      this.world.player.hiddenIn = 'title';
      this.world.player.x = this.world.player.y = -4000;
      this.app.audio.hum(0); this.app.audio.drones([]); this.app.audio.alarm(false);
      return;
    }
    this.app.audio.music(this.state.escape ? 'escape' : 'game');
    document.addEventListener('visibilitychange', this.onHide);
    window.addEventListener('blur', this.onAway);
    document.addEventListener('fullscreenchange', this.onFullscreen);
    window.addEventListener('focus', this.onBack);
    this.away = false;
    if (this.mode === 'continue') { this.showHud(); void this.openCurtain(); return; }
    const c = this.cameras.main;
    this.open('intro', { x: this.world.player.x + 8 - c.scrollX, y: this.world.player.y - 28 - c.scrollY });
    const moving = this.time.addEvent({ delay: 300, loop: true, callback: () => { if (this.overlay || this.world.player.hiddenIn) return; moving.remove(); this.hint('move', `${this.key('up')} ${this.key('left')} ${this.key('down')} ${this.key('right')}  Move`); } });
  }
  private tearDown(): void {
    document.removeEventListener('visibilitychange', this.onHide);
    window.removeEventListener('blur', this.onAway);
    document.removeEventListener('fullscreenchange', this.onFullscreen);
    window.removeEventListener('focus', this.onBack);
    this.dropViews();
    this.app.audio.drones([]); this.app.audio.alarm(false); this.app.audio.hum(0); this.app.audio.mood('calm'); this.app.audio.paused(false);
  }
  /** The window lost focus while a shutter was moving, so the pause has to wait for it. */
  private away = false;
  private onHide = (): void => { if (document.hidden) this.onAway(); };
  private onAway = (): void => {
    this.away = this.busy;
    if (!this.busy && !(this.overlay && FREEZES.has(this.overlay))) this.pauseGame();
  };
  /** Browsers keep Esc for themselves in fullscreen, so leaving it that way pauses too. */
  private onFullscreen = (): void => { if (!document.fullscreenElement) this.onAway(); };
  private onBack = (): void => { this.away = false; };

  private dropViews(): void {
    if (!this.views) return;
    this.views.fx.destroy(); this.views.light.destroy(); this.views.actors.destroy(); this.views.room.destroy();
    this.views = null;
  }
  private buildViews(): void {
    this.dropViews();
    const room = this.world.room;
    this.views = {
      room: new RoomView(this, room), actors: new ActorsView(this, room),
      light: new LightView(this, room, this.app.settings), fx: new Fx(this, room, this.app.settings),
    };
    this.snapCamera();
    this.draw(0);
  }
  private showHud(): void { this.scene.launch('hud'); this.scene.bringToTop('hud'); }
  private async openCurtain(): Promise<void> {
    this.busy = true;
    await this.views!.fx.shutter(false, 420);
    this.busy = false;
  }

  // ------------------------------------------------------------ frame

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.1);
    if (this.mode === 'attract') { this.attract(dt); return; }
    if (this.away) this.onAway();
    const frozen = this.busy || (this.overlay !== null && FREEZES.has(this.overlay));
    if (!frozen) {
      this.world.step(this.overlay ? NO_INPUT : this.input_(), dt);
      if (!this.overlay && this.keys.pressed('pause')) this.pauseGame();
      else if (!this.overlay && this.keys.pressed('wrist')) this.open('wrist', {});
    }
    this.keys.endFrame();
    for (const e of this.world.drain()) this.handle(e);
    if (!frozen && this.state.escape) this.tremors();
    if (!frozen) this.teach();
    this.moveCamera(dt);
    this.draw(frozen ? 0 : dt);
    this.voices();
  }
  private input_(): PlayerInput {
    const k = this.keys;
    return {
      mx: (k.held('right') ? 1 : 0) - (k.held('left') ? 1 : 0), my: (k.held('down') ? 1 : 0) - (k.held('up') ? 1 : 0),
      run: k.held('run'), sneak: k.held('sneak'), use: k.pressed('use'), throwing: k.held('throw'),
    };
  }
  private draw(dt: number): void {
    const v = this.views, w = this.world;
    if (!v) return;
    const time = w.time, player = w.player;
    v.room.reveal(player.hiddenIn ? null : player, dt);
    v.room.update({ time, dt, zones: w.state.zones, obj: (id) => w.objState(id) });
    v.actors.update({ time, dt, player, drones: w.drones, cameras: w.cameras, bolts: w.bolts });
    v.light.update({
      time, dt, zones: w.state.zones, since: w.since, grid: w.grid, gridVersion: w.grid.version, player, drones: w.drones, cameras: w.cameras,
      alarm: w.alarm?.zone ?? null, escape: w.state.escape !== null, pulse: this.app.audio.pulse,
    });
    v.fx.update(time, dt, player, w.state.zones);
  }
  /** The restarted site shakes itself apart a little. Only for show. */
  private tremors(): void {
    const t = this.world.time, fx = this.views!.fx, c = this.cameras.main, g = this.world.grid;
    if (this.nextTremor === 0 || this.nextTremor > t + 20) this.nextTremor = t + 6;
    if (t < this.nextTremor) return;
    this.nextTremor = t + 10 + Math.random() * 7;
    fx.shake(2, 900);
    this.app.audio.play('rumble', { gain: 0.6 + Math.random() * 0.4, pan: Math.random() - 0.5 });
    for (let i = 0; i < 14; i++) {
      const x = c.scrollX + Math.random() * VIEW_W, y = c.scrollY + Math.random() * VIEW_H;
      if (!g.solid(Math.floor(x / TILE), Math.floor(y / TILE))) this.time.delayedCall(Math.random() * 700, () => this.views?.fx.dust(x, y, 2));
    }
  }
  private cameraGoal(): [number, number] {
    const p = this.world.player, look = p.aim ? { x: (p.aim.x - p.x) * 0.4, y: (p.aim.y - p.y) * 0.4 } : { n: { x: 0, y: -18 }, s: { x: 0, y: 18 }, e: { x: 26, y: 0 }, w: { x: -26, y: 0 } }[p.dir];
    const w = this.world.grid.w * TILE, h = this.world.grid.h * TILE;
    const fit = (c: number, view: number, size: number) => (size <= view ? (size - view) / 2 : Math.max(0, Math.min(size - view, c - view / 2)));
    return [fit(p.x + look.x, VIEW_W, w), fit(p.y - 8 + look.y, VIEW_H, h)];
  }
  private snapCamera(): void {
    if (this.mode !== 'attract') [this.camX, this.camY] = this.cameraGoal();
    this.cameras.main.setScroll(Math.round(this.camX), Math.round(this.camY));
  }
  private moveCamera(dt: number): void {
    const [x, y] = this.cameraGoal(), k = 1 - Math.exp(-dt * 5.5);
    this.camX += (x - this.camX) * k; this.camY += (y - this.camY) * k;
    this.cameras.main.setScroll(Math.round(this.camX), Math.round(this.camY));
  }
  private voices(): void {
    const w = this.world, a = this.app.audio, p = w.player;
    const zone = w.grid.zoneAt(p.x, p.y);
    a.hum(zone && w.state.zones[zone] ? 1 : 0);
    const list: DroneVoice[] = w.drones.filter((d) => d.awake > 0).map((d) => ({
      id: d.id, type: d.type, mood: d.mood, awake: d.awake,
      near: Math.max(0, 1 - Math.hypot(d.x - p.x, d.y - p.y) / 260), pan: Math.max(-1, Math.min(1, (d.x - p.x) / 190)),
    }));
    a.drones(list);
    const m = w.threat().mood;
    a.mood(w.alarm || m === 'chase' ? 'chase' : m === 'suspicious' || m === 'search' ? 'suspicion' : 'calm');
  }

  // ------------------------------------------------------------ what happened this frame

  private at(x: number, y: number): { gain: number; pan: number } {
    const p = this.world.player, d = Math.hypot(x - p.x, y - p.y);
    return { gain: Math.max(0.12, 1 - d / 420), pan: Math.max(-1, Math.min(1, (x - p.x) / 200)) };
  }
  private atObj(id: string): { gain: number; pan: number } {
    const o = this.world.room.objects.find((q) => q.id === id);
    return o ? this.at((o.x + 0.5) * TILE, (o.y + 0.5) * TILE) : { gain: 1, pan: 0 };
  }
  private toast(text: string, kind: 'info' | 'item' | 'warn' | 'save'): void { if (this.scene.isActive('hud')) (this.scene.get('hud') as Hud).toast(text, kind); }
  private key(a: Action): string { return keyLabel(this.app.settings.keys[a][0]); }
  /** Said once, the first time it matters, and never to someone picking up a longer save. */
  private hint(id: string, text: string): void { if (!this.hints.has(id) && !this.seasoned) { this.hints.add(id); this.toast(text, 'info'); } }
  private seasoned = false;
  private teach(): void {
    const w = this.world, p = w.player;
    if (p.lit && w.drones.some((d) => d.active && Math.hypot(d.x - p.x, d.y - p.y) < 230)) this.hint('light', 'In shadow they cannot see as far');
    if (w.drones.some((d) => d.type === 'porter' && d.active && Math.abs(d.x - p.x) < 200 && Math.abs(d.y - p.y) < 115)) this.hint('porter', 'Porters carry a lamp. The dark will not hide you from one');
  }

  private handle(e: GameEvent): void {
    const a = this.app.audio, fx = this.views!.fx, w = this.world;
    const play = (id: SfxId, o?: { gain?: number; pan?: number; rate?: number }) => a.play(id, o);
    switch (e.type) {
      case 'noise':
        fx.noiseRing(e.x, e.y, e.r, e.source !== 'step');
        if (e.source === 'debris') { play('debris'); fx.dust(e.x, e.y, 3); this.hint('sneak', `${this.key('sneak')}  Sneak. No sound, even over debris`); }
        break;
      case 'step':
        if (e.move === 'sneak') break;
        play(e.floor === ':' ? 'stepGrate' : e.move === 'run' ? 'stepRun' : 'step');
        if (e.move === 'run') fx.dust(w.player.x, w.player.y, 1);
        break;
      case 'mood':
        if (e.mood === 'suspicious') { play('moodSuspicious', this.at(e.x, e.y)); this.hint('sight', 'It has noticed something. Break its line of sight'); }
        else if (e.mood === 'search') play('moodSearch', this.at(e.x, e.y));
        else if (e.mood === 'chase') { play('moodChase'); fx.shake(3, 220); } else if (e.mood === 'return') play('moodReturn', this.at(e.x, e.y));
        break;
      case 'cameraSpotted': play('camera', this.at(e.x, e.y)); fx.moodMark(e.x, e.y - 8, 'suspicious'); break;
      case 'droneWake': play('droneWake', this.at(e.x, e.y)); fx.dust(e.x, e.y, 4); break;
      case 'droneLand': play('droneLand', this.at(e.x, e.y)); fx.dust(e.x, e.y, 5); break;
      case 'alarm': a.alarm(e.on); if (!e.on) this.hint('calm', 'They have lost you'); break;
      case 'door': {
        const o = w.room.objects.find((q) => q.id === e.id);
        if (e.open && o?.kind === 'door' && o.card) play('unlock', this.atObj(e.id));
        play(e.manual ? 'doorManual' : e.open ? 'door' : 'doorClose', this.atObj(e.id));
        break;
      }
      case 'denied': play('denied'); if (e.id === 'bolts') this.toast(e.text, 'warn'); break;
      case 'zone': this.zoneChanged(e.zone, e.on); break;
      case 'pickup':
        play(e.item === 'card1' || e.item === 'card2' ? 'card' : 'pickup');
        this.toast(e.item === 'bolts' ? 'Bolts x3' : e.text, 'item');
        if (e.item === 'bolts') this.hint('throw', `Hold ${this.key('throw')}, steer with the move keys, let go. Drones go to the noise`);
        if (e.item === 'wedge') this.hint('wedge', 'The wedge holds a powered door open');
        if (e.item === 'fuse') this.toast('Keeps one more zone lit, once Security links the grid', 'info');
        break;
      case 'hide': play(e.entered ? 'hideIn' : 'hideOut'); if (e.entered) this.hint('hide', 'Safe, unless one saw you get in'); break;
      case 'wedge': play('hideIn'); this.toast('Door wedged', 'info'); break;
      case 'duct': play('duct'); break;
      case 'throw': play('throw'); break;
      case 'boltLand': play('boltLand', this.at(e.x, e.y)); fx.sparks(e.x, e.y); break;
      case 'machine': if (e.on) play('machine', this.atObj(e.id)); break;
      case 'switch': this.switched(e.action, e.id); break;
      case 'flag': { const t = FLAG_TOAST[e.flag]; if (t) this.toast(t, 'info'); if (e.flag === 'laser') play('laserOff'); if (e.flag === 'primed') play('primed'); break; }
      case 'checkpoint': play('checkpoint'); this.toast(this.saved ? 'Saved' : 'Saved for this visit only', 'save'); break;
      case 'open':
        if (e.overlay === 'log') { play('log'); this.open('wrist', { log: e.id }); } else this.open(e.overlay, { id: e.id });
        break;
      case 'caught': void this.caught(e.by, e.zone); break;
      case 'timeUp': this.closeOverlay(); a.alarm(false); a.drones([]); play('shutter'); fx.shake(4, 500); this.open('gameover', undefined); break;
      case 'room': void this.changeRoom(e.to, e.spawn); break;
      case 'liftOpen': play('liftHere'); fx.shake(1, 300); break;
      case 'enterLift': void this.finish('surface'); break;
    }
  }
  private zoneChanged(zone: ZoneId, on: boolean): void {
    const here = ZONES.find((z) => z.id === zone)!.room === this.world.room.id;
    this.app.audio.play(on ? 'zoneUp' : this.state.escape ? 'blackout' : 'zoneDown', { gain: here ? 1 : 0.35 });
    if (this.state.escape && !on) this.toast(`${zoneName(zone)} is dark for ten seconds`, 'info');
  }
  private switched(action: SwitchObj['action'], id: string): void {
    const a = this.app.audio, fx = this.views!.fx, o = this.world.room.objects.find((q) => q.id === id)!, x = (o.x + 0.5) * TILE, y = (o.y + 0.5) * TILE;
    if (action === 'crane') { a.play('crane'); fx.shake(1, 2600); fx.sparks(x, y - 12); }
    else if (action === 'reactor') { a.play('reactorStart'); a.music('escape'); fx.shake(4, 1800); fx.steam(x, y); this.toast('Quarantine: the lift is sealing', 'warn'); this.toast('Each panel can now black out one zone, once', 'info'); }
    else if (action === 'liftCall') { a.play('liftCall'); this.toast('The lift is coming', 'info'); }
    else {
      a.play('valve'); fx.steam(x, y - 8);
      const n = (['valve1', 'valve2', 'valve3'] as const).filter((f) => this.world.has(f) || f === action).length;
      if (n < 3) this.toast(`Valve ${n} of 3`, 'info');
    }
  }

  // ------------------------------------------------------------ big moments

  private async changeRoom(to: Parameters<World['enter']>[0], spawn: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.dropOverlay();
    this.app.audio.alarm(false);
    this.app.audio.play('shutter');
    await this.views!.fx.shutter(true, 240);
    const first = !this.state.visited.includes(to);
    this.world.enter(to, spawn);
    this.buildViews();
    const open = this.views!.fx.shutter(false, 300);
    if (first) this.toast(ROOM_NAMES[to], 'info');
    // Held keys carry on, so walking through a door does not stop you on the other side.
    this.keys.endFrame();
    await open;
    this.busy = false;
  }
  private async caught(by: string, zone: string): Promise<void> {
    const a = this.app.audio;
    this.dropOverlay();
    a.alarm(false); a.drones([]); a.play('caught');
    this.views!.fx.shake(5, 260);
    this.busy = true;
    // Let the grab land before the card cuts in.
    await new Promise((r) => this.time.delayedCall(400, r));
    this.busy = false;
    this.open('caught', { by, zone });
  }
  private async finish(ending: 'surface' | 'blackout'): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.dropOverlay();
    const s = this.state.stats, a = this.app.audio;
    a.alarm(false); a.drones([]); a.play('ending'); a.play('shutter');
    await this.views!.fx.shutter(true, ending === 'surface' ? 900 : 600);
    clearSave();
    const data: SceneData['ending'] = { ending, time: s.time, spotted: s.spotted, caught: s.caught, logs: this.state.logs.length };
    this.scene.stop('hud');
    a.music(ending);
    this.scene.start('ending', data);
  }
  private pauseGame(): void { if (!this.world.over) this.open('pause', undefined); }

  private open(o: Overlay, data: object | undefined): void {
    this.dropOverlay();
    this.overlay = o;
    this.world.cancelAim();
    this.keys.settle();
    if (FREEZES.has(o) && o !== 'caught' && o !== 'intro') this.app.audio.paused(true);
    this.scene.launch(o, data);
    this.scene.bringToTop(o);
  }
  private dropOverlay(): void {
    if (!this.overlay) return;
    this.scene.stop(this.overlay);
    if (this.overlay === 'intro') this.showHud();
    this.overlay = null;
    this.keys.settle();
    this.app.audio.paused(false);
  }

  // ------------------------------------------------------------ title background

  private attract(dt: number): void {
    const w = this.world;
    this.attractClock += dt;
    w.player.hiddenIn = 'title';
    const beat = Math.floor(this.attractClock / 9) % 2 === 0;
    if (w.state.zones.test !== beat) w.toggleZone('panel-lab', beat ? 'test' : 'ward');
    w.step(NO_INPUT, dt);
    w.drain();
    const sway = (this.attractClock / 34) * Math.PI * 2, gw = w.grid.w * TILE - VIEW_W, gh = w.grid.h * TILE - VIEW_H;
    this.camX = gw * (0.5 - 0.42 * Math.cos(sway)); this.camY = gh * (0.5 - 0.35 * Math.sin(sway * 2 + 0.6));
    this.cameras.main.setScroll(Math.round(this.camX), Math.round(this.camY));
    this.draw(dt);
  }

  // ------------------------------------------------------------ UiGame, used by the overlay scenes

  hud(): ReturnType<UiGame['hud']> {
    const h = this.world.hud(), c = this.cameras.main;
    if (this.overlay || this.busy) h.prompt = null;
    if (h.prompt) { h.prompt.x = Math.round(h.prompt.x - c.scrollX); h.prompt.y = Math.round(h.prompt.y - c.scrollY); }
    return h;
  }
  panel(id: string): ReturnType<UiGame['panel']> { return this.world.panel(id); }
  toggleZone(panelId: string, zone: ZoneId): boolean { return this.world.toggleZone(panelId, zone); }
  shutDown(): void { if (!this.world.over) void this.finish('blackout'); }
  terminal(id: string): ReturnType<UiGame['terminal']> { return this.world.terminal(id); }
  turnTile(id: string, i: number): void { this.world.turnTile(id, i); }
  keypad(id: string): ReturnType<UiGame['keypad']> { return this.world.keypad(id); }
  tryCode(id: string, code: string): boolean { return this.world.tryCode(id, code); }
  map(): ReturnType<UiGame['map']> {
    return (Object.keys(ROOM_NAMES) as (keyof typeof ROOM_NAMES)[]).map((room) => ({
      room, name: ROOM_NAMES[room], visited: this.state.visited.includes(room), here: this.state.room === room,
      zones: ZONES.filter((z) => z.room === room).map((z) => ({ id: z.id, name: z.name, on: this.state.zones[z.id] })),
    }));
  }
  closeOverlay(): void { this.dropOverlay(); }
  restartCheckpoint(): void {
    this.dropOverlay();
    this.app.audio.alarm(false);
    if (this.scene.isActive('hud')) (this.scene.get('hud') as Hud).hush();
    this.world.restart();
    this.world.drain();
    // From the top, so the escape does not restart at its most frantic.
    if (this.state.escape) this.app.audio.music('none');
    this.app.audio.music(this.state.escape ? 'escape' : 'game');
    this.buildViews();
    void this.openCurtain();
  }
}
