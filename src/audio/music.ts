// Runs the score (see score.ts): one grid, layers that come and go, and tracks that hand over to each other.
import type { AudioApi } from '../contracts';
import { PULSE, Voice } from './kit';
import { type Mix, ease } from './mix';
import { SCORE } from './score';

export type TrackId = Parameters<AudioApi['music']>[0];
export type MoodId = Parameters<AudioApi['mood']>[0];

/** 32 steps to a story pulse (four seconds), so 60 and 120 beats a minute both land on it. */
export const STEPS = 32;
export const STEP = PULSE / STEPS;

/** Start a voice at `t`. `wet` is how much of it goes to the hall. */
export type Play = (t: number, wet: number, make: (v: Voice) => void) => void;
export interface Beat {
  /** Grid step since the track began. */
  k: number;
  t: number;
  /** True on the first step after a layer comes in, so it can speak at once. */
  first: boolean;
  rnd: () => number;
  play: Play;
}
export interface Part { name: string; level?: number; /** Starts silent and waits for the mood. */ waits?: boolean; write(b: Beat): void }

interface Layer { part: Part; dry: GainNode; wet: GainNode; next: number; first: boolean; on: boolean; /** Still written until here while it fades away. */ offAt: number }
interface Track { id: TrackId; start: number; dry: GainNode; wet: GainNode; layers: Layer[]; endAt: number }

export class Music {
  private track: Track | null = null;
  private old: Track[] = [];
  private ringing: { voice: Voice; send: GainNode | null }[] = [];
  private mood: MoodId = 'calm';
  constructor(private readonly mix: Mix) {}

  get voices(): number { return this.ringing.length; }

  play(id: TrackId, t: number): void {
    if (id === (this.track?.id ?? 'none')) return;
    if (this.track) {
      const tr = this.track, fade = id === 'escape' ? 0.35 : id === 'none' ? 0.5 : 1.3;
      ease(tr.dry.gain, 0, t, fade / 3);
      ease(tr.wet.gain, 0, t, fade / 3);
      tr.endAt = t + fade * 2.4;
      this.old.push(tr);
      this.track = null;
    }
    if (id === 'none') return;
    this.mix.restartPulse(t);
    const k = this.mix.kit, dry = k.gain(1, this.mix.music), wet = k.gain(1, this.mix.musicHall);
    this.track = {
      id, start: t, dry, wet, endAt: Infinity,
      layers: SCORE[id].map((part) => {
        const level = part.level ?? 1, v = part.waits ? 0 : 1;
        return { part, dry: k.gain(v, k.gain(level, dry)), wet: k.gain(v, k.gain(level, wet)), next: 0, first: true, on: !part.waits, offAt: -1 };
      }),
    };
    this.layers(t);
  }

  /** Suspicion and chase are layers over the same bed. They come in at once and take three seconds to leave. */
  setMood(m: MoodId, t: number): void {
    this.mood = m;
    this.layers(t);
  }
  /** Back to the plain bed at once: the danger these layers were about is gone. */
  reset(t: number): void {
    this.mood = 'calm';
    for (const l of this.track?.layers ?? []) {
      if (!l.part.waits) continue;
      l.on = false;
      l.offAt = t;
      for (const g of [l.dry, l.wet]) ease(g.gain, 0, t, 0.1);
    }
  }
  private layers(t: number): void {
    for (const l of this.track?.layers ?? []) {
      if (!l.part.waits) continue;
      const on = l.part.name === 'chase' ? this.mood === 'chase' : this.mood !== 'calm';
      if (on === l.on) continue;
      l.on = on;
      if (on) {
        l.first = true;
        // From the next step, but never over notes already written before it was last switched off.
        l.next = Math.max(l.next, Math.ceil((t - this.track!.start) / STEP + 0.05));
      } else l.offAt = t + 4;
      for (const g of [l.dry, l.wet]) ease(g.gain, on ? 1 : 0, t, on ? 0.12 : 1.1);
    }
  }

  /** Write everything that starts before `until`. */
  pump(now: number, until: number): void {
    const tr = this.track, k = this.mix.kit;
    if (!tr) return;
    for (const l of tr.layers) {
      const stop = l.on ? until : Math.min(until, l.offAt);
      const play: Play = (t, wet, make) => {
        const voice = new Voice(k, t);
        voice.out.connect(l.dry);
        const send = wet > 0 ? k.gain(wet, l.wet) : null;
        if (send) voice.out.connect(send);
        make(voice);
        voice.finish();
        this.ringing.push({ voice, send });
      };
      for (; tr.start + l.next * STEP < stop; l.next++) {
        const t = tr.start + l.next * STEP;
        // After a long stall, drop what was missed instead of playing it all at once.
        if (t < now - 0.05) continue;
        l.part.write({ k: l.next, t: Math.max(t, now), first: l.first, rnd: k.rnd, play });
        l.first = false;
      }
    }
  }

  sweep(t: number): void {
    this.ringing = this.ringing.filter((r) => {
      if (r.voice.end + 0.1 > t) return true;
      r.voice.out.disconnect();
      r.send?.disconnect();
      return false;
    });
    this.old = this.old.filter((o) => {
      if (o.endAt > t) return true;
      for (const l of o.layers) { l.dry.disconnect(); l.wet.disconnect(); }
      o.dry.disconnect(); o.wet.disconnect();
      return false;
    });
  }
}
