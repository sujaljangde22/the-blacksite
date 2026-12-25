// Synthesis toolkit. Everything is built from oscillators and generated noise, on any BaseAudioContext,
// so the same code plays live and renders offline for measuring.

export type Rng = () => number;
export function seeded(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
export const db = (d: number): number => 10 ** (d / 20);

/** Seconds per beat of the story pulse. The hum, the lights, the drones and all the music breathe at this rate. */
export const PULSE = 4;

/**
 * Pitch in semitones above the mains hum. The hum is 50 Hz, heard as a slightly sharp G, and every pitched
 * sound in the game is tuned to it: the building itself is the keynote. 0 = G1, 12 = G2, 24 = G3, 36 = G4.
 * The home mode is G Phrygian: G A-flat B-flat C D E-flat F = 0 1 3 5 7 8 10.
 */
export const note = (n: number): number => 50 * 2 ** (n / 12);

/** Partials of struck things: [ratio, level, decay]. */
export type Partials = readonly (readonly [number, number, number])[];
export const PLATE: Partials = [[1, 1, 1], [1.53, 0.7, 0.8], [2.14, 0.62, 0.66], [2.79, 0.5, 0.5], [3.61, 0.36, 0.4], [4.83, 0.26, 0.28], [6.37, 0.16, 0.2]];
export const BAR: Partials = [[1, 1, 1], [2.756, 0.55, 0.55], [5.404, 0.32, 0.32], [8.933, 0.16, 0.18]];
export const BOX: Partials = [[1, 1, 1], [1.41, 0.7, 0.8], [2.27, 0.45, 0.55], [3.13, 0.25, 0.4]];
export const GLASS: Partials = [[1, 1, 1], [2.32, 0.6, 0.6], [4.25, 0.35, 0.35], [6.63, 0.2, 0.22]];

export type NoiseKind = 'white' | 'pink' | 'brown' | 'crackle' | 'cogs';
export type WaveKind = OscillatorType | 'soft' | 'reed' | 'mains';

const SPEC: Record<'soft' | 'reed' | 'mains', number[]> = {
  soft: [1, 0.32, 0.12, 0.045, 0.02],
  reed: [1, 0.62, 0.7, 0.34, 0.4, 0.18, 0.2, 0.09, 0.08, 0.04],
  //      50   100 150   200   250   300   350   400   450  500   550   600
  mains: [0.34, 1, 0.26, 0.78, 0.13, 0.56, 0.1, 0.4, 0.07, 0.25, 0.04, 0.17, 0.02, 0.1],
};

function wave(ctx: BaseAudioContext, amps: number[]): PeriodicWave {
  const real = new Float32Array(amps.length + 1);
  const imag = new Float32Array(amps.length + 1);
  amps.forEach((a, i) => { imag[i + 1] = a; });
  return ctx.createPeriodicWave(real, imag);
}

/** Overlaps the end of a noise recording with its start, so it loops without a seam. */
function seamless(d: Float32Array, out: Float32Array, fade: number): void {
  const n = out.length;
  out.set(d.subarray(0, n));
  for (let i = 0; i < fade; i++) {
    const x = i / fade;
    out[i] = d[i]! * Math.sqrt(x) + d[n + i]! * Math.sqrt(1 - x);
  }
}

function noiseBuffer(ctx: BaseAudioContext, kind: NoiseKind, secs: number, rnd: Rng): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * secs), fade = Math.floor(sr * 0.12);
  const raw = new Float32Array(n + fade);
  if (kind === 'white') for (let i = 0; i < raw.length; i++) raw[i] = rnd() * 2 - 1;
  else if (kind === 'pink') {
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = rnd() * 2 - 1;
      a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913;
      raw[i] = (a + b + c + w * 0.1848) * 0.24;
    }
  } else if (kind === 'brown') {
    let a = 0;
    for (let i = 0; i < raw.length; i++) { a = a * 0.996 + (rnd() * 2 - 1) * 0.06; raw[i] = a * 1.6; }
  } else if (kind === 'crackle') {
    // Sparse snaps of very uneven size, like a bad contact.
    for (let i = 0; i < raw.length;) {
      i += Math.floor(sr * (0.002 + 0.05 * rnd() ** 2.5));
      const g = rnd() ** 3, len = Math.floor(sr * (0.0004 + 0.0018 * rnd()));
      for (let j = 0; j < len && i + j < raw.length; j++) raw[i + j] = raw[i + j]! + (rnd() * 2 - 1) * g * (1 - j / len);
    }
  } else {
    // One turn of a worn gear: eight teeth, one chipped, none quite evenly spaced.
    const teeth = 8;
    for (let k = 0; k < teeth; k++) {
      const at = Math.floor(sr * secs * (k + (rnd() - 0.5) * 0.18 + 0.1) / teeth);
      const g = k === 2 ? 1 : 0.42 + rnd() * 0.22, f = k === 2 ? 0.86 : 1 + (rnd() - 0.5) * 0.12;
      for (let j = 0; j < sr * 0.11 && at + j < n; j++) {
        const t = j / sr, on = Math.min(1, t / 0.0015);
        raw[at + j] = raw[at + j]! + g * on * (
          Math.sin(2 * Math.PI * 182 * f * t) * 0.6 * Math.exp(-t * 42)
          + Math.sin(2 * Math.PI * 418 * f * t) * 0.4 * Math.exp(-t * 60)
          + Math.sin(2 * Math.PI * 1130 * f * t) * 0.12 * Math.exp(-t * 110)
          + (rnd() * 2 - 1) * 0.3 * Math.exp(-t * 240));
      }
    }
  }
  const buf = ctx.createBuffer(1, n, sr);
  if (kind === 'cogs') buf.getChannelData(0).set(raw.subarray(0, n));
  else seamless(raw, buf.getChannelData(0), fade);
  return buf;
}

interface Space { secs: number; pre: number; build: number; low: number; high: number; split: number; bright: number; early: readonly (readonly [number, number])[] }
/** A decaying two-band noise tail: the top dies faster than the bottom, as it does in a real room. */
function impulse(ctx: BaseAudioContext, s: Space, rnd: Rng): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * s.secs);
  const buf = ctx.createBuffer(2, n, sr);
  const k = 1 - Math.exp((-2 * Math.PI * s.split) / sr), kh = 1 - Math.exp((-2 * Math.PI * 110) / sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lo = 0, rumble = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr - s.pre;
      if (t < 0) continue;
      const w = rnd() * 2 - 1;
      lo += k * (w - lo);
      const x = (lo * 2.2 * Math.exp((-6.9 * t) / s.low) + (w - lo) * s.bright * Math.exp((-6.9 * t) / s.high)) * Math.min(1, t / s.build);
      rumble += kh * (x - rumble);
      d[i] = (x - rumble) * Math.min(1, (n - i) / (sr * 0.05));
    }
    for (const [at, g] of s.early) {
      const i0 = Math.floor(sr * at * (c ? 1.07 : 1));
      for (let j = 0; j < 40 && i0 + j < n; j++) d[i0 + j] = d[i0 + j]! + (rnd() * 2 - 1) * g * Math.exp(-j / 9);
    }
  }
  return buf;
}
/** Hard tiled ward or corridor. */
const ROOM: Space = { secs: 0.7, pre: 0.004, build: 0.004, low: 0.55, high: 0.4, split: 1500, bright: 0.5, early: [[0.005, 0.9], [0.0093, -0.7], [0.0147, 0.6], [0.0221, 0.45], [0.031, -0.35]] };
/** The whole facility: long, dark, far away. */
const HALL: Space = { secs: 3.6, pre: 0.026, build: 0.07, low: 3.5, high: 1.25, split: 900, bright: 0.28, early: [[0.031, 0.25], [0.047, 0.2], [0.071, 0.16]] };

/** Shared, reusable materials for one audio context. */
export class Kit {
  readonly room: AudioBuffer;
  readonly hall: AudioBuffer;
  private readonly noises: Record<NoiseKind, AudioBuffer>;
  private readonly waves: Record<'soft' | 'reed' | 'mains', PeriodicWave>;
  private readonly curves = new Map<number, Float32Array<ArrayBuffer>>();
  readonly rnd: Rng;

  constructor(readonly ctx: BaseAudioContext, seed = 11) {
    this.rnd = seeded(seed);
    const r = seeded(1977);
    this.noises = {
      white: noiseBuffer(ctx, 'white', 3.1, r), pink: noiseBuffer(ctx, 'pink', 5.3, r), brown: noiseBuffer(ctx, 'brown', 7.9, r),
      crackle: noiseBuffer(ctx, 'crackle', 3.7, r), cogs: noiseBuffer(ctx, 'cogs', 1.6, r),
    };
    this.waves = { soft: wave(ctx, SPEC.soft), reed: wave(ctx, SPEC.reed), mains: wave(ctx, SPEC.mains) };
    this.room = impulse(ctx, ROOM, r);
    this.hall = impulse(ctx, HALL, r);
  }

  gain(v: number, into?: AudioNode | AudioParam): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    if (into) link(g, into);
    return g;
  }
  osc(kind: WaveKind, f: number, into: AudioNode | AudioParam): OscillatorNode {
    const o = this.ctx.createOscillator();
    if (kind === 'soft' || kind === 'reed' || kind === 'mains') o.setPeriodicWave(this.waves[kind]);
    else o.type = kind;
    o.frequency.value = f;
    link(o, into);
    return o;
  }
  noise(kind: NoiseKind, into: AudioNode | AudioParam, speed = 1): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noises[kind];
    s.loop = true;
    s.playbackRate.value = speed;
    link(s, into);
    return s;
  }
  filter(type: BiquadFilterType, f: number, q: number, into: AudioNode): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(into);
    return b;
  }
  /** Soft saturation. 1 is gentle, 6 is hard. */
  drive(amount: number, into: AudioNode): WaveShaperNode {
    let c = this.curves.get(amount);
    if (!c) {
      c = new Float32Array(new ArrayBuffer(1025 * 4));
      for (let i = 0; i < 1025; i++) c[i] = Math.tanh(amount * (i / 512 - 1)) / Math.tanh(amount);
      this.curves.set(amount, c);
    }
    const w = this.ctx.createWaveShaper();
    w.curve = c;
    w.connect(into);
    return w;
  }
  pan(p: number, into: AudioNode): StereoPannerNode {
    const s = this.ctx.createStereoPanner();
    s.pan.value = Math.max(-1, Math.min(1, p));
    s.connect(into);
    return s;
  }
  reverb(ir: AudioBuffer, into: AudioNode): ConvolverNode {
    const c = this.ctx.createConvolver();
    c.buffer = ir;
    c.connect(into);
    return c;
  }
  /** Random start point, so two uses of the same noise never line up. */
  offset(kind: NoiseKind): number { return this.rnd() * this.noises[kind].duration * 0.98; }
}
function link(n: AudioNode, into: AudioNode | AudioParam): void {
  if (into instanceof AudioParam) n.connect(into); else n.connect(into);
}

interface Shape { /** Seconds after the voice starts. */ at?: number; /** Attack, hold, decay to silence. */ a?: number; h?: number; d: number; g: number; into?: AudioNode; /** Fade out in a straight line, so overlapping chords hand over without a hole. */ even?: boolean }
export interface ToneOpts extends Shape { f: number; to?: number; glide?: number; wave?: WaveKind; detune?: number }
export interface NoiseOpts extends Shape { f: number; to?: number; glide?: number; q?: number; type?: BiquadFilterType; src?: NoiseKind; speed?: number }
export interface FmOpts extends Shape { f: number; to?: number; glide?: number; ratio: number; index: number; indexTo?: number }
export interface ModalOpts { at?: number; f: number; set: Partials; d: number; g: number; a?: number; into?: AudioNode; spread?: number }

/** One finished sound: a handful of short-lived nodes behind a single output. */
export class Voice {
  readonly out: GainNode;
  end: number;
  private readonly lfos: OscillatorNode[] = [];

  constructor(readonly kit: Kit, readonly t0: number, readonly rate = 1) {
    this.out = kit.gain(1);
    this.end = t0 + 0.02;
  }

  rand(a: number, b: number): number { return a + (b - a) * this.kit.rnd(); }
  /** 1, give or take `amount`. */
  vary(amount: number): number { return 1 + (this.kit.rnd() * 2 - 1) * amount; }

  private env(s: Shape, into: AudioNode): { node: GainNode; from: number; till: number } {
    const from = this.t0 + (s.at ?? 0), a = Math.max(0.0008, s.a ?? 0.0015), h = s.h ?? 0;
    const node = this.kit.gain(0, into), p = node.gain;
    p.setValueAtTime(0, from);
    p.linearRampToValueAtTime(s.g, from + a);
    if (h > 0) p.setValueAtTime(s.g, from + a + h);
    if (!s.even) p.exponentialRampToValueAtTime(s.g * 0.001, from + a + h + s.d);
    const till = from + a + h + s.d + 0.008;
    p.linearRampToValueAtTime(0, till);
    this.end = Math.max(this.end, till + 0.01);
    return { node, from, till: till + 0.005 };
  }
  private sweep(p: AudioParam, f: number, to: number | undefined, from: number, len: number): void {
    p.setValueAtTime(f * this.rate, from);
    if (to !== undefined) p.exponentialRampToValueAtTime(to * this.rate, from + len);
  }

  tone(o: ToneOpts): this {
    const e = this.env(o, o.into ?? this.out);
    const osc = this.kit.osc(o.wave ?? 'sine', o.f, e.node);
    if (o.detune) osc.detune.value = o.detune;
    this.sweep(osc.frequency, o.f, o.to, e.from, o.glide ?? (o.a ?? 0) + (o.h ?? 0) + o.d);
    osc.start(e.from); osc.stop(e.till);
    return this;
  }
  noise(o: NoiseOpts): this {
    const e = this.env(o, o.into ?? this.out), src = o.src ?? 'white';
    const flt = this.kit.filter(o.type ?? 'bandpass', Math.min(20000, o.f), o.q ?? 0.8, e.node);
    this.sweep(flt.frequency, o.f, o.to, e.from, o.glide ?? (o.a ?? 0) + (o.h ?? 0) + o.d);
    const n = this.kit.noise(src, flt, o.speed ?? 1);
    n.start(e.from, this.kit.offset(src)); n.stop(e.till);
    return this;
  }
  fm(o: FmOpts): this {
    const e = this.env(o, o.into ?? this.out), len = o.glide ?? (o.a ?? 0) + (o.h ?? 0) + o.d;
    const car = this.kit.osc('sine', o.f, e.node);
    const depth = this.kit.gain(0, car.frequency);
    const mod = this.kit.osc('sine', o.f * o.ratio, depth);
    this.sweep(car.frequency, o.f, o.to, e.from, len);
    this.sweep(mod.frequency, o.f * o.ratio, o.to === undefined ? undefined : o.to * o.ratio, e.from, len);
    const scale = o.f * o.ratio * this.rate;
    depth.gain.setValueAtTime(o.index * scale, e.from);
    depth.gain.exponentialRampToValueAtTime(Math.max(0.001, o.indexTo ?? o.index * 0.1) * scale, e.from + len);
    for (const x of [car, mod]) { x.start(e.from); x.stop(e.till); }
    return this;
  }
  /** Struck metal, glass or wood: decaying partials that do not line up into a chord. */
  modal(o: ModalOpts): this {
    const into = o.into ?? this.out, loose = o.spread ?? 0.012;
    for (const [ratio, level, decay] of o.set) {
      const f = o.f * ratio * this.vary(loose);
      if (f > 15000) continue;
      this.tone({ at: o.at ?? 0, f, a: o.a ?? 0.0008, d: Math.max(0.012, o.d * decay), g: o.g * level * this.vary(0.18), into });
    }
    return this;
  }

  /** Level that shakes: motors, buzz, bowing. */
  tremolo(rate: number, depth: number, o: { to?: number; glide?: number; into?: AudioNode; wave?: OscillatorType } = {}): GainNode {
    const g = this.kit.gain(1 - depth / 2, o.into ?? this.out);
    const lfo = this.kit.osc(o.wave ?? 'sine', rate, this.kit.gain(depth / 2, g.gain));
    lfo.frequency.setValueAtTime(rate, this.t0);
    if (o.to !== undefined) lfo.frequency.exponentialRampToValueAtTime(o.to, this.t0 + (o.glide ?? 1));
    lfo.start(this.t0);
    this.lfos.push(lfo);
    return g;
  }
  filter(type: BiquadFilterType, f: number, q = 0.7, o: { to?: number; at?: number; glide?: number; into?: AudioNode } = {}): BiquadFilterNode {
    const b = this.kit.filter(type, f, q, o.into ?? this.out);
    if (o.to !== undefined) this.sweep(b.frequency, f, o.to, this.t0 + (o.at ?? 0), o.glide ?? 0.5);
    return b;
  }
  drive(amount: number, into: AudioNode = this.out): WaveShaperNode { return this.kit.drive(amount, into); }
  pan(p: number, into: AudioNode = this.out): StereoPannerNode { return this.kit.pan(p, into); }

  /** Cut everything dead at this moment. */
  gate(at: number, len = 0.008): this {
    this.out.gain.setValueAtTime(1, this.t0 + at);
    this.out.gain.linearRampToValueAtTime(0, this.t0 + at + len);
    this.end = Math.min(this.end, this.t0 + at + len + 0.01);
    return this;
  }
  finish(): this { for (const l of this.lfos) l.stop(this.end); return this; }
}
