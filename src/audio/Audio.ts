// The game's sound. Everything is made from oscillators and generated noise when it is needed; there are no files.
// `Engine` runs on any audio context, so dev/audio.ts can render and measure exactly what the player hears.
// `Audio` is what the game holds: safe before the first key press, and safe where there is no sound at all.
import type { AudioApi, DroneVoice, SfxId } from '../contracts';
import { Alarm, Hum } from './ambience';
import { Drones } from './drones';
import { PULSE } from './kit';
import { Mix, type Volumes } from './mix';
import { type MoodId, Music, type TrackId } from './music';
import { SfxPlayer } from './sfx';

export interface PlayOpts { gain?: number; pan?: number; rate?: number }

export class Engine {
  readonly mix: Mix;
  readonly sfx: SfxPlayer;
  readonly hum: Hum;
  readonly alarm: Alarm;
  readonly drones: Drones;
  readonly music: Music;
  constructor(readonly ctx: BaseAudioContext, t = ctx.currentTime, seed?: number) {
    this.mix = new Mix(ctx, ctx.destination, t, seed);
    this.sfx = new SfxPlayer(this.mix);
    this.hum = new Hum(this.mix, t);
    this.alarm = new Alarm(this.mix);
    this.drones = new Drones(this.mix);
    this.music = new Music(this.mix);
  }
  /** The scene has started over: nothing from the last attempt may ring on into this one. */
  hush(t: number): void { this.sfx.hush(t); this.music.reset(t); }
  /** Write music up to `until` and let go of everything finished. */
  tick(now: number, until: number): void {
    this.music.pump(now, until);
    this.sfx.sweep(now); this.alarm.sweep(now); this.drones.sweep(now); this.music.sweep(now);
  }
}

/** How far ahead music is written, in seconds. Longer than a browser's slowest timer in a visible tab. */
const AHEAD = 0.9;

export class Audio implements AudioApi {
  private engine: Engine | null = null;
  private ctx: AudioContext | null = null;
  private failed = false;
  private readonly want: { volumes: Volumes | null; track: TrackId; mood: MoodId; hum: number; alarm: boolean; paused: boolean } = {
    volumes: null, track: 'none', mood: 'calm', hum: 0, alarm: false, paused: false,
  };
  private heardDrones = 0;
  private openedAt = -1e9;

  unlock(): void {
    if (this.failed) return;
    if (!this.ctx) {
      const Ctor = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) { this.failed = true; return; }
      try {
        this.ctx = new Ctor({ latencyHint: 'interactive' });
        const e = this.engine = new Engine(this.ctx), t = this.now(), w = this.want;
        if (w.volumes) e.mix.volumes(w.volumes, t);
        if (w.paused) e.mix.paused(true, t);
        e.music.setMood(w.mood, t);
        e.music.play(w.track, t);
        e.hum.set(w.hum, t);
        e.alarm.set(w.alarm, t);
        this.openedAt = performance.now();
        setInterval(() => this.tick(), 60);
        document.addEventListener('visibilitychange', () => this.wake());
        // Some browsers refuse the first try or stop the sound later on (a call, a headset). Any key or click brings it back.
        for (const kind of ['keydown', 'pointerdown', 'touchend'] as const) window.addEventListener(kind, () => this.wake(), { capture: true, passive: true });
      } catch (err) {
        // No sound device or a blocked context: the game carries on in silence.
        console.warn('Sound is unavailable.', err);
        this.failed = true;
        this.engine = null;
        return;
      }
    }
    this.wake();
  }
  /** Nothing plays on in a hidden tab. */
  private wake(): void {
    const c = this.ctx;
    if (!c) return;
    const done = document.hidden ? c.suspend() : c.state === 'running' ? null : c.resume();
    done?.catch(() => { /* not allowed yet; the next key press tries again */ });
  }
  private now(): number { return this.ctx!.currentTime + 0.005; }
  private tick(): void {
    const e = this.engine;
    if (!e || this.ctx!.state !== 'running') return;
    const t = this.now();
    // If the game stops reporting drones without saying so (a scene closed), they must not hang in the air.
    if (this.heardDrones && !this.want.paused && t - this.heardDrones > 0.6) { this.heardDrones = 0; e.drones.update([], t); }
    e.tick(t, t + AHEAD);
  }

  volumes(v: Volumes): void { this.want.volumes = { ...v }; this.engine?.mix.volumes(v, this.now()); }
  play(id: SfxId, o?: PlayOpts): void {
    if (!this.engine) return;
    // The key press that opens the sound should itself be heard; after that, nothing queues up while it is stopped.
    if (this.ctx!.state !== 'running' && performance.now() - this.openedAt > 400) return;
    this.engine.sfx.play(id, this.now(), o);
  }
  music(track: TrackId): void {
    // Asking for the track that is already playing is how a checkpoint restart sounds from here.
    const over = track === 'title' || track === 'none' || track === this.want.track;
    this.want.track = track;
    if (over) this.want.mood = 'calm';
    if (!this.engine) return;
    if (over) this.engine.hush(this.now());
    this.engine.music.play(track, this.now());
    this.tick();
  }
  mood(m: MoodId): void {
    if (m === this.want.mood) return;
    this.want.mood = m;
    if (!this.engine) return;
    this.engine.music.setMood(m, this.now());
    this.tick();
  }
  hum(level: number): void { this.want.hum = level; this.engine?.hum.set(level, this.now()); }
  drones(list: DroneVoice[]): void {
    if (!this.engine) return;
    this.heardDrones = this.now();
    this.engine.drones.update(list, this.heardDrones);
  }
  alarm(on: boolean): void { this.want.alarm = on; this.engine?.alarm.set(on, this.now()); }
  paused(on: boolean): void { this.want.paused = on; this.engine?.mix.paused(on, this.now()); }

  /** 0..1, the story pulse as the music and hum are playing it now. Lights that follow this breathe with the sound. */
  get pulse(): number {
    const s = this.engine ? this.ctx!.currentTime - this.engine.mix.pulseStart : performance.now() / 1000;
    return 0.5 - 0.5 * Math.cos((2 * Math.PI * Math.max(0, s)) / PULSE);
  }
}
