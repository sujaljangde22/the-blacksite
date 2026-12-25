// Players for the score. Each one is a few notes on a Voice, sent to a layer of the current track.
import { PLATE, Voice, note } from './kit';

/** Slow strings with most of the top filed off. `dark` is the filter in hertz. */
export function pad(v: Voice, notes: readonly number[], o: { a: number; h: number; d: number; g: number; dark: number; open?: number; width?: number }): void {
  const lp = v.filter('lowpass', o.dark, 0.5, o.open ? { to: o.open, glide: o.a + o.h * 0.5 } : {});
  const each = o.g / Math.sqrt(notes.length), wide = o.width ?? 0.5;
  notes.forEach((n, i) => {
    const side = notes.length > 1 ? (i / (notes.length - 1)) * 2 - 1 : 0, late = i * 0.05;
    const p = v.pan(side * wide * (i % 2 ? -1 : 1), lp);
    v.tone({ at: late, f: note(n), wave: 'soft', a: o.a, h: o.h, d: o.d, g: each, into: p, even: true });
    v.tone({ at: late, f: note(n), wave: 'sawtooth', detune: 6 + i * 1.5, a: o.a * 1.2, h: o.h * 0.9, d: o.d, g: each * 0.24, into: p, even: true });
    v.tone({ at: late, f: note(n), wave: 'sawtooth', detune: -7 - i, a: o.a * 1.1, h: o.h * 0.9, d: o.d, g: each * 0.24, into: p, even: true });
  });
}

/** An old piano with felt on the hammers, in a room no one has tuned it for. */
export function felt(v: Voice, n: number, g: number, o: { at?: number; pan?: number; long?: number } = {}): void {
  const f = note(n), at = o.at ?? 0, out = v.pan(o.pan ?? 0);
  const long = (o.long ?? 1) * Math.max(0.5, Math.min(1.7, 170 / f + 0.45));
  for (let i = 1; i <= 8; i++) {
    const p = f * i * Math.sqrt(1 + 0.00045 * i * i);
    if (p > 5200) break;
    const amp = (g / i ** 1.75) * (i === 7 ? 0.2 : 1);
    v.tone({ at, f: p, a: 0.006, d: (4.4 * long) / (0.75 + i * 0.35), g: amp });
    if (i < 4) v.tone({ at, f: p * 1.0017, a: 0.007, d: (5.6 * long) / (0.75 + i * 0.35), g: amp * 0.5, into: out });
  }
  v.noise({ at, src: 'pink', type: 'lowpass', f: 420, a: 0.003, d: 0.09, g: g * 0.5, into: out });
}

/** A steel plate bowed at its edge: slow to speak, beating against itself. */
export function bowed(v: Voice, n: number, g: number, o: { at?: number; a?: number; d?: number; pan?: number } = {}): void {
  const f = note(n), at = o.at ?? 0, a = o.a ?? 1.6, d = o.d ?? 3.4, out = v.pan(o.pan ?? 0);
  const bow = v.tremolo(v.rand(4.2, 6), 0.22, { into: out });
  for (const [r, k] of [[1, 1], [1.0035, 0.8], [2.003, 0.26], [2.756, 0.13], [2.763, 0.1], [5.404, 0.035]] as const) {
    v.tone({ at: at + v.rand(0, 0.12), f: f * r, a: a * (0.8 + r * 0.1), h: 0.2, d, g: g * 0.5 * k, into: bow });
  }
  v.noise({ at, f: f * 2.76, q: 9, a, d: d * 0.6, g: g * 0.35, into: bow });
}

/** The pulse as something felt more than heard: one slow breath of the keynote. */
export function breathe(v: Voice, g: number, len = 4, n = 0): void {
  v.tone({ f: note(n), a: len * 0.48, d: len * 0.52, g, even: true });
  v.tone({ f: note(n + 12) * 1.002, wave: 'soft', a: len * 0.48, d: len * 0.5, g: g * 0.55, even: true });
  v.tone({ f: note(n + 19), a: len * 0.5, d: len * 0.46, g: g * 0.24, even: true });
}

/** Skin and floorboards. */
export function drum(v: Voice, f: number, d: number, g: number, snap = 0.3): void {
  v.tone({ f: f * 2.4, to: f, glide: 0.05, a: 0.0015, d, g: g * 0.62 });
  v.tone({ f: f * 4.1, to: f * 2.2, glide: 0.035, wave: 'triangle', a: 0.0015, d: d * 0.6, g: g * 0.55 });
  v.noise({ src: 'pink', type: 'lowpass', f: 2600, to: 420, glide: 0.06, a: 0.001, d: 0.1, g: g * snap * 2.6 });
}
/** A pipe struck with something small. */
export function tick(v: Voice, f: number, g: number, d = 0.05): void {
  v.modal({ f, set: PLATE.slice(0, 4), d, g: g * 0.4, spread: 0.02 });
  v.noise({ f: f * 2.6, q: 1.3, a: 0.0008, d: 0.014, g: g * 0.7 });
}
/** Short, dark, driving bass note. */
export function pluck(v: Voice, n: number, g: number, bright: number, d = 0.24): void {
  const lp = v.filter('lowpass', bright, 2.2, { to: Math.max(90, bright * 0.28), glide: d * 0.7 });
  v.tone({ f: note(n), wave: 'sawtooth', a: 0.003, h: 0.02, d, g: g * 0.6, into: lp });
  v.tone({ f: note(n + 12), wave: 'square', detune: 5, a: 0.003, h: 0.02, d: d * 0.9, g: g * 0.36, into: lp });
  v.tone({ f: note(n), a: 0.003, h: 0.02, d, g: g * 0.24 });
}
/** Massed strings shaking at the bow tip. */
export function shiver(v: Voice, notes: readonly number[], o: { rate: number; a: number; h: number; d: number; g: number; bright: number }): void {
  const lp = v.filter('lowpass', o.bright, 0.7), hp = v.filter('highpass', 190, 0.5, { into: lp });
  const each = o.g / Math.sqrt(notes.length);
  notes.forEach((n, i) => {
    const shake = v.tremolo(o.rate * v.vary(0.05), 0.65, { into: v.pan((i % 2 ? 0.55 : -0.55) * (0.4 + i * 0.2), hp) });
    for (const cents of [-9, 7]) v.tone({ f: note(n), wave: 'sawtooth', detune: cents + i, a: o.a, h: o.h, d: o.d, g: each * 0.5, into: shake });
  });
}
/** Low brass, or a ship, or the building. */
export function horn(v: Voice, n: number, g: number, o: { at?: number; a?: number; h?: number; d?: number; bright?: number } = {}): void {
  const at = o.at ?? 0, a = o.a ?? 0.08, h = o.h ?? 0.4, d = o.d ?? 0.8;
  const lp = v.filter('lowpass', (o.bright ?? 900) * 0.35, 0.8, { to: o.bright ?? 900, at, glide: a * 2.5 });
  for (const [c, k] of [[-6, 0.5], [6, 0.5]] as const) v.tone({ at, f: note(n), wave: 'sawtooth', detune: c, a, h, d, g: g * k, into: lp });
  v.tone({ at, f: note(n - 12), wave: 'soft', a, h, d, g: g * 0.5 });
}
