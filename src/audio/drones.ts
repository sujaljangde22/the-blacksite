// One continuous voice per machine. You should know what it is, where it is and what it thinks before you see it.
import type { DroneVoice } from '../contracts';
import type { DroneMood } from '../core/types';
import { note } from './kit';
import { Control, type Mix } from './mix';

interface Feel {
  /** Motor speed, 1 = at ease. */
  speed: number;
  /** Shake of the rotor or gears, per second. */
  shake: number;
  /** 0 smooth .. 1 rough. */
  edge: number;
  level: number;
  /** Two-note call: pitches (see `note`), seconds between the notes, seconds between calls, loudness, and how hard it is struck. */
  call: readonly [number, number, number, number, number, number];
}
/** The Orderly hums a falling third, the interval children are sung to sleep with. Its mood bends the interval. */
const ORDERLY: Record<DroneMood, Feel> = {
  patrol: { speed: 1, shake: 11, edge: 0, level: 1, call: [39, 36, 0.8, 4, 0.5, 0] },
  return: { speed: 0.9, shake: 9.5, edge: 0, level: 0.9, call: [36, 31, 1, 4, 0.42, 0] },
  suspicious: { speed: 1.16, shake: 15, edge: 0.3, level: 1.25, call: [37, 42, 0.36, 1.5, 0.52, 0.4] },
  search: { speed: 1.24, shake: 17, edge: 0.4, level: 1.3, call: [42, 37, 0.5, 1, 0.46, 0.5] },
  chase: { speed: 1.62, shake: 27, edge: 1, level: 1.2, call: [44, 43, 0.125, 0.25, 0.55, 1] },
};
/** The Porter has no song, only gears and a tired steering servo. */
const PORTER: Record<DroneMood, Feel> = {
  patrol: { speed: 1, shake: 5, edge: 0.1, level: 1, call: [15, 20, 1.5, 4, 0.5, 0] },
  return: { speed: 0.88, shake: 4.4, edge: 0.05, level: 0.9, call: [15, 12, 1.5, 4, 0.42, 0] },
  suspicious: { speed: 0.72, shake: 6.5, edge: 0.35, level: 1.2, call: [18, 25, 0.5, 2, 0.8, 0.3] },
  search: { speed: 1.2, shake: 7, edge: 0.45, level: 1.3, call: [25, 18, 0.7, 1.4, 0.75, 0.4] },
  chase: { speed: 1.95, shake: 12, edge: 1, level: 1.35, call: [27, 33, 0.25, 0.5, 0.8, 1] },
};

class Machine {
  private readonly out: GainNode;
  private readonly sends: GainNode[];
  private readonly nodes: AudioScheduledSourceNode[] = [];
  private readonly level: Control;
  private readonly muffle: Control;
  private readonly pan: Control;
  private readonly far: Control;
  /** Everything the mood changes. */
  private readonly moods: ((f: Feel, t: number) => void)[] = [];
  private readonly voice: OscillatorNode;
  private readonly voiceGain: GainNode;
  private readonly voiceMod: GainNode;
  private mood: DroneMood | null = null;
  private nextCall = 0;
  /** 0..1: how late this one answers, so a ward full of them does not call as one. */
  private readonly stagger: number;
  gone = Infinity;

  constructor(mix: Mix, private readonly type: DroneVoice['type'], t: number) {
    const k = mix.kit, orderly = type === 'orderly';
    this.out = k.gain(0);
    const pan = k.pan(0, mix.world);
    this.out.connect(pan);
    const hall = k.gain(0.2, mix.hall), room = k.gain(0.12, mix.room);
    pan.connect(hall); pan.connect(room);
    this.sends = [hall, room];
    const muffle = k.filter('lowpass', 500, 0.5, this.out);
    this.level = new Control(this.out.gain, 0.07, 0.015);
    this.muffle = new Control(muffle.frequency, 0.07, 0.02);
    this.pan = new Control(pan.pan, 0.07, 0.02);
    this.far = new Control(hall.gain, 0.15, 0.03);

    // No two machines are quite alike, and none starts in step with another. Two in perfect unison would be
    // twice as loud as they should be and sound like one.
    const own = 1 + (k.rnd() - 0.5) * 0.024, cents = 1200 * Math.log2(own);
    this.stagger = k.rnd();
    const run = <T extends AudioScheduledSourceNode>(n: T): T => {
      if (n instanceof AudioBufferSourceNode) n.start(t, k.rnd() * n.buffer!.duration * 0.98);
      else {
        if (n instanceof OscillatorNode) n.detune.value = cents;
        n.start(t + k.rnd() * 0.09);
      }
      this.nodes.push(n);
      return n;
    };
    const glide = (p: AudioParam, of: (f: Feel) => number, tau = 0.16): void => {
      let last = Number.NaN;
      this.moods.push((f, at) => {
        const v = of(f);
        if (Number.isNaN(last)) p.setValueAtTime(v, at); else if (v !== last) { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, tau); }
        last = v;
      });
    };

    const body = k.gain(1, muffle);
    const rough = k.gain(0, k.drive(6, k.filter('bandpass', orderly ? 1250 : 720, 0.6, muffle)));
    glide(rough.gain, (f) => f.edge * (orderly ? 0.55 : 0.8));

    // The blades or teeth chop the sound at a speed you can count.
    const chop = k.gain(orderly ? 0.8 : 0.7, body);
    chop.connect(rough);
    const chopLfo = run(k.osc('sine', 10, k.gain(orderly ? 0.2 : 0.3, chop.gain)));
    glide(chopLfo.frequency, (f) => f.shake);

    if (orderly) {
      // Air cushion: a soft whirr with a hollow fan note inside it.
      const whirr = k.filter('bandpass', 560, 1.3, k.gain(1.25, chop));
      run(k.noise('pink', whirr));
      glide(whirr.frequency, (f) => 560 * f.speed);
      const skirt = k.filter('bandpass', 2700, 0.7, k.gain(0.26, chop));
      run(k.noise('pink', skirt));
      glide(skirt.frequency, (f) => 2700 * f.speed);
      for (const [r, g] of [[1, 0.15], [1.012, 0.12], [2.008, 0.05]] as const) {
        const o = run(k.osc('soft', 150, k.gain(g, chop)));
        glide(o.frequency, (f) => note(19) * r * f.speed, 0.22);
      }
    } else {
      // Gear train under load, one chipped tooth, and the belly of the thing rolling over.
      const cogs = run(k.noise('cogs', k.gain(1.7, body)));
      cogs.connect(rough);
      glide(cogs.playbackRate, (f) => f.speed * own, 0.25);
      const belly = k.filter('lowpass', 420, 0.9, k.gain(0.46, chop));
      glide(belly.frequency, (f) => 420 + 520 * f.edge);
      for (const [r, g] of [[1, 0.5], [1.496, 0.26], [2.013, 0.3]] as const) {
        const o = run(k.osc('sawtooth', 50, k.gain(g, belly)));
        glide(o.frequency, (f) => 44 * r * f.speed, 0.28);
      }
      run(k.noise('brown', k.filter('bandpass', 190, 0.7, k.gain(0.6, chop))));
    }

    // The call: a breathy sine for one, a servo for the other.
    this.voiceGain = k.gain(0, orderly ? muffle : k.filter('bandpass', 640, 0.7, muffle));
    this.voice = run(k.osc(orderly ? 'soft' : 'reed', note(36), this.voiceGain));
    this.voiceMod = k.gain(0, this.voice.frequency);
    run(k.osc('sine', orderly ? 67 : 31, this.voiceMod));
  }

  update(v: DroneVoice, t: number): void {
    const feel = (this.type === 'orderly' ? ORDERLY : PORTER)[v.mood];
    if (v.mood !== this.mood) {
      for (const m of this.moods) m(feel, t);
      const first = this.mood === null;
      this.mood = v.mood;
      this.quiet(t);
      this.nextCall = t + (first ? 0.4 + 1.4 * this.stagger : 0.12 + Math.min(0.5, feel.call[3] * 0.5) * this.stagger);
    }
    const near = Math.max(0, Math.min(1, v.near)), awake = Math.max(0, Math.min(1, v.awake));
    this.level.set(near ** 1.1 * awake ** 1.2 * feel.level * (this.type === 'orderly' ? 0.135 : 0.115), t);
    // Far away only the low part gets through the walls; asleep it has no top either.
    this.muffle.set(320 * 28 ** (near * (0.45 + 0.55 * awake)), t);
    this.pan.set(Math.max(-1, Math.min(1, v.pan)) * 0.85, t);
    this.far.set(0.12 + 0.5 * (1 - near), t);
    if (awake > 0.85) this.sing(feel, t);
    else this.nextCall = Math.max(this.nextCall, t + 0.3);
  }

  private quiet(t: number): void {
    this.voiceGain.gain.cancelScheduledValues(t);
    this.voiceGain.gain.setTargetAtTime(0, t, 0.03);
    this.voice.frequency.cancelScheduledValues(t);
  }
  private sing(feel: Feel, t: number): void {
    if (this.nextCall > t + 0.12) return;
    const [a, b, apart, every, loud, bite] = feel.call;
    const orderly = this.type === 'orderly', at = Math.max(this.nextCall, t + 0.01);
    const g = this.voiceGain.gain, f = this.voice.frequency, peak = loud * (orderly ? 1.15 : 0.62);
    this.voiceMod.gain.setTargetAtTime(bite * (orderly ? 150 : 40), at, 0.05);
    if (orderly) {
      const rise = 0.02 + 0.1 * (1 - bite);
      f.setValueAtTime(note(a), at);
      g.setTargetAtTime(peak, at, rise / 2);
      g.setTargetAtTime(peak * 0.25, at + rise * 2, apart * 0.4);
      f.setTargetAtTime(note(b), at + apart, 0.012 + 0.02 * (1 - bite));
      g.setTargetAtTime(peak * 0.9, at + apart, rise / 2);
      g.setTargetAtTime(0, at + apart + rise * 2, Math.min(0.5, (every - apart) * 0.3));
    } else {
      // The servo leans one way, thinks, and comes back.
      f.setValueAtTime(note(a), at);
      g.setTargetAtTime(peak, at, 0.05);
      f.setTargetAtTime(note(b), at + 0.05, apart * 0.35);
      f.setTargetAtTime(note(a), at + apart, apart * 0.3);
      g.setTargetAtTime(0, at + apart * 1.35, Math.min(0.25, every * 0.08));
    }
    this.nextCall = at + every;
  }

  leave(t: number): void {
    if (this.gone !== Infinity) return;
    this.gone = t + 1.6;
    this.level.set(0, t);
    for (const n of this.nodes) n.stop(t + 1.5);
  }
  release(): void { this.out.disconnect(); for (const s of this.sends) s.disconnect(); }
}

export class Drones {
  private readonly here = new Map<string, Machine>();
  private leaving: Machine[] = [];
  /** Nearest first; the rest would not be heard over these. */
  private static readonly MAX = 6;
  constructor(private readonly mix: Mix) {}

  get count(): number { return this.here.size + this.leaving.length; }

  update(list: DroneVoice[], t: number): void {
    const audible = list.length > Drones.MAX ? [...list].sort((a, b) => b.near - a.near).slice(0, Drones.MAX) : list;
    for (const [id, m] of this.here) {
      if (audible.some((v) => v.id === id)) continue;
      m.leave(t);
      this.leaving.push(m);
      this.here.delete(id);
    }
    for (const v of audible) {
      let m = this.here.get(v.id);
      if (!m) { m = new Machine(this.mix, v.type, t); this.here.set(v.id, m); }
      m.update(v, t);
    }
  }
  sweep(t: number): void {
    this.leaving = this.leaving.filter((m) => {
      if (m.gone > t) return true;
      m.release();
      return false;
    });
  }
}
