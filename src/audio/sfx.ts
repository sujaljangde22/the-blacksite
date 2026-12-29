// Every one-shot sound. Dry, physical, low: relays, ballasts, cold steel, bare feet, breath.
import type { SfxId } from '../contracts';
import { BAR, BOX, GLASS, PLATE, db, note } from './kit';
import type { Mix } from './mix';
import { Voice } from './kit';

export interface SfxDef {
  make(v: Voice): void;
  /** Trim in decibels, set by measuring (see dev/audio.ts). */
  level: number;
  room?: number;
  hall?: number;
  /** Voices of this sound that may overlap. */
  max?: number;
  /** Repeats closer together than this many seconds are dropped. */
  gap?: number;
  /** 'front' is not muffled by the pause menu and has no reverb. 'alert' is a warning: the world steps back for it. */
  group?: 'world' | 'front' | 'alert';
  /** Random loudness change per use, in decibels. */
  loose?: number;
}

// ------------------------------------------------------------ building blocks

/** Contacts snapping shut: the click, its bounce, and the box it is mounted in. */
function relay(v: Voice, at: number, g: number, size = 1): void {
  v.noise({ at, f: 3300 / size, q: 1.1, a: 0.0006, d: 0.014 * size, g: g * 0.8 });
  v.noise({ at: at + 0.006 * size + v.rand(0, 0.003), f: 2500 / size, q: 1.4, a: 0.0006, d: 0.01, g: g * 0.45 });
  v.modal({ at, f: 610 / size, set: BOX, d: 0.05 * size, g: g * 0.4, spread: 0.04 });
  v.tone({ at, f: 185 / size, to: 88 / size, glide: 0.04 * size, a: 0.001, d: 0.075 * size, g: g * 0.6 });
}
/** Something heavy coming to rest. */
function thud(v: Voice, at: number, f: number, d: number, g: number, into?: AudioNode): void {
  v.tone({ at, f: f * 1.9, to: f, glide: d * 0.28, a: 0.0015, d, g, into });
  v.tone({ at, f: f * 3.6, to: f * 2.1, glide: d * 0.2, wave: 'triangle', a: 0.0015, d: d * 0.55, g: g * 0.55, into });
  v.noise({ at, src: 'pink', type: 'lowpass', f: 1500, to: 260, q: 0.5, a: 0.001, d: d * 0.5, g: g * 1.7, into });
}
/** A fluorescent tube: the starter ticks, the gas catches, drops out, and holds. */
function tube(v: Voice, at: number, pan: number, g: number, hold: number): void {
  const out = v.pan(pan);
  const buzz = (from: number, h: number, d: number, k: number): void => {
    v.tone({ at: from, f: 100, wave: 'sawtooth', a: 0.003, h, d, g: g * 0.3 * k, into: v.filter('bandpass', 2300 * v.vary(0.15), 0.7, { into: out }) });
    v.tone({ at: from, f: 200, wave: 'mains', a: 0.003, h, d, g: g * 0.16 * k, into: out });
  };
  v.modal({ at, f: 2150 * v.vary(0.12), set: GLASS, d: 0.09, g: g * 0.35, into: out });
  let t = at + 0.012;
  const tries = 1 + Math.floor(v.rand(0, 2.6));
  for (let i = 0; i < tries; i++) {
    buzz(t, 0.012 + v.rand(0, 0.03), 0.03, 0.8);
    t += v.rand(0.07, 0.15);
    v.modal({ at: t, f: 2500 * v.vary(0.16), set: GLASS, d: 0.05, g: g * 0.17, into: out });
  }
  buzz(t, 0.05, hold, 1);
}
/** Breath through an open mouth. In is higher and thinner than out. */
export function breath(v: Voice, at: number, len: number, g: number, inward: boolean, into: AudioNode = v.out): void {
  const f = inward ? 1500 : 820, a = len * (inward ? 0.62 : 0.24);
  v.noise({ at, src: 'pink', f, to: inward ? 1900 : 520, q: 0.9, a, d: len - a + 0.12, g, into });
  v.noise({ at, src: 'white', f: f * 2.3, q: 1.6, a, d: len - a, g: g * 0.14, into });
}
/** Geared motor running between two speeds. */
function servo(v: Voice, at: number, f0: number, f1: number, len: number, g: number): void {
  const body = v.filter('bandpass', (f0 + f1) * 2.2, 0.9);
  v.tone({ at, f: f0, to: f1, wave: 'sawtooth', a: 0.02, h: len * 0.72, d: len * 0.3, glide: len * 0.8, g: g * 0.5, into: body });
  v.tone({ at, f: f0 * 1.507, to: f1 * 1.507, wave: 'triangle', a: 0.02, h: len * 0.7, d: len * 0.3, glide: len * 0.8, g: g * 0.35 });
  v.noise({ at, src: 'pink', f: f0 * 7, to: f1 * 7, q: 1.4, a: 0.02, h: len * 0.7, d: len * 0.3, glide: len * 0.8, g: g * 0.4 });
}
/** Metal dragged against metal, catching and slipping. */
function groan(v: Voice, at: number, f0: number, f1: number, len: number, g: number): void {
  const shake = v.tremolo(v.rand(17, 24), 0.75, { to: v.rand(9, 13), glide: at + len });
  for (const [m, q, k] of [[4.1, 9, 1], [9.7, 12, 0.55], [17.3, 14, 0.28]] as const) {
    const body = v.filter('bandpass', f0 * m, q, { to: f1 * m * v.vary(0.04), at, glide: len, into: shake });
    v.tone({ at, f: f0, to: f1, glide: len, wave: 'sawtooth', a: len * 0.15, h: len * 0.4, d: len * 0.6, g: g * 1.6 * k, into: body });
    v.noise({ at, src: 'pink', type: 'lowpass', f: 6000, a: len * 0.15, h: len * 0.3, d: len * 0.6, g: g * 0.9 * k, into: body });
  }
}
/** Air moving: ducts, doors, pipes. */
function air(v: Voice, at: number, f0: number, f1: number, a: number, h: number, d: number, g: number, q = 0.6, into?: AudioNode): void {
  v.noise({ at, src: 'pink', f: f0, to: f1, q, a, h, d, g, into });
}
function click(v: Voice, at: number, f: number, g: number, d = 0.012): void {
  v.noise({ at, f, q: 1.2, a: 0.0006, d, g });
  v.tone({ at, f: f * 0.23, to: f * 0.14, glide: 0.012, a: 0.0006, d: d * 1.8, g: g * 0.6 });
}

// ------------------------------------------------------------ the sounds

export const SFX: Record<SfxId, SfxDef> = {
  // Bare feet on vinyl: the heel, then the ball of the foot.
  step: {
    level: -11.5, room: 0.22, max: 3, gap: 0.09, loose: 1.2,
    make(v) {
      const p = v.vary(0.16), toe = v.rand(0.03, 0.05);
      v.tone({ f: 150 * p, to: 86 * p, glide: 0.045, a: 0.004, d: 0.065, g: 0.3 });
      v.noise({ src: 'pink', type: 'lowpass', f: 560 * p, q: 0.4, a: 0.005, d: 0.07, g: 1.7 });
      v.noise({ at: toe, src: 'pink', f: 820 * v.vary(0.22), q: 0.7, a: 0.008, d: 0.06, g: 1.05 });
      v.noise({ at: toe + 0.01, f: 2500 * v.vary(0.2), q: 0.8, a: 0.007, d: 0.035, g: 0.07 });
    },
  },
  stepRun: {
    level: -7.5, room: 0.3, hall: 0.05, max: 4, gap: 0.07, loose: 1.6,
    make(v) {
      const p = v.vary(0.13), slap = v.rand(0.012, 0.022);
      v.tone({ f: 165 * p, to: 68 * p, glide: 0.06, a: 0.002, d: 0.13, g: 0.6 });
      v.noise({ src: 'pink', type: 'lowpass', f: 900 * p, q: 0.5, a: 0.002, d: 0.1, g: 2.1 });
      v.noise({ at: slap, f: 1500 * v.vary(0.18), q: 0.7, a: 0.002, d: 0.05, g: 0.5 });
      v.noise({ at: slap + 0.05, src: 'pink', f: 620 * v.vary(0.2), q: 0.7, a: 0.012, d: 0.09, g: 0.8 });
    },
  },
  stepGrate: {
    level: -8, room: 0.2, hall: 0.16, max: 4, gap: 0.08, loose: 1.6,
    make(v) {
      const p = v.vary(0.09);
      v.tone({ f: 120 * p, to: 80 * p, glide: 0.05, a: 0.003, d: 0.08, g: 0.3 });
      v.noise({ src: 'pink', type: 'lowpass', f: 760 * p, q: 0.4, a: 0.003, d: 0.06, g: 1.2 });
      v.modal({ at: 0.003, f: 392 * p, set: PLATE, d: 0.42, g: 0.17, a: 0.002, spread: 0.05 });
      // The panel is loose in its frame.
      v.modal({ at: v.rand(0.035, 0.06), f: 610 * v.vary(0.1), set: PLATE, d: 0.16, g: 0.08, spread: 0.06 });
      v.noise({ at: v.rand(0.04, 0.07), f: 3100, q: 1.2, d: 0.012, g: 0.07 });
    },
  },
  debris: {
    level: 2.3, room: 0.3, hall: 0.07, max: 3, gap: 0.12, loose: 2,
    make(v) {
      v.noise({ src: 'pink', type: 'lowpass', f: 1100, to: 400, a: 0.003, d: 0.12, g: 0.4 });
      let t = 0;
      for (let i = 0; i < 11; i++) {
        const g = v.rand(0.25, 1) * (1 - i / 16);
        v.noise({ at: t, f: v.rand(2600, 6800), q: 1.6, a: 0.0006, d: v.rand(0.008, 0.03), g: 0.5 * g });
        if (i % 2 === 0) v.modal({ at: t, f: v.rand(1900, 3700), set: GLASS, d: v.rand(0.05, 0.16), g: 0.16 * g, spread: 0.05 });
        t += v.rand(0.008, 0.045);
      }
    },
  },
  throw: {
    level: -8, room: 0.15, max: 2,
    make(v) {
      air(v, 0, 480, 1500, 0.07, 0, 0.14, 0.8, 0.9);
      v.noise({ at: 0.02, f: 2400, to: 3600, q: 0.8, a: 0.05, d: 0.09, g: 0.12 });
      breath(v, 0.03, 0.16, 0.18, false);
    },
  },
  boltLand: {
    level: -5.5, room: 0.25, hall: 0.3, max: 4,
    make(v) {
      let t = 0, gap = v.rand(0.12, 0.16), g = 1;
      const f = 1780 * v.vary(0.09);
      for (let i = 0; i < 6; i++) {
        v.modal({ at: t, f: f * v.vary(0.05), set: BAR, d: 0.2 * (0.4 + g * 0.6), g: 0.4 * g, spread: 0.03 });
        v.noise({ at: t, f: 4200, q: 0.8, a: 0.0006, d: 0.012, g: 0.55 * g });
        v.tone({ at: t, f: 420, to: 260, glide: 0.02, d: 0.035, g: 0.3 * g });
        t += gap; gap *= v.rand(0.52, 0.68); g *= 0.62;
      }
      // Then it rolls.
      const roll = v.tremolo(27, 0.9, { to: 11, glide: 0.75 });
      v.noise({ at: t, f: 1500, q: 1.6, a: 0.04, h: 0.05, d: 0.32, g: 0.1, into: roll });
    },
  },

  door: {
    level: -7, room: 0.25, hall: 0.12, max: 3,
    make(v) {
      relay(v, 0, 0.45, 1.2);
      v.noise({ at: 0.004, type: 'highpass', f: 2600, q: 0.5, a: 0.004, d: 0.13, g: 0.12 });
      air(v, 0.015, 340, 820, 0.05, 0.1, 0.12, 0.75, 0.8);
      servo(v, 0.01, 92, 148, 0.24, 0.3);
      thud(v, 0.25, 78, 0.16, 0.65);
      v.modal({ at: 0.25, f: 310, set: PLATE, d: 0.2, g: 0.07 });
    },
  },
  doorClose: {
    level: -9.5, room: 0.25, hall: 0.16, max: 3,
    make(v) {
      air(v, 0, 760, 300, 0.05, 0.11, 0.1, 0.65, 0.8);
      servo(v, 0, 140, 88, 0.22, 0.26);
      thud(v, 0.22, 58, 0.24, 1);
      relay(v, 0.225, 0.4, 1.4);
      v.modal({ at: 0.222, f: 236, set: PLATE, d: 0.26, g: 0.1 });
      v.noise({ at: 0.27, type: 'highpass', f: 1900, to: 3400, q: 0.5, a: 0.02, d: 0.24, g: 0.07 });
    },
  },
  doorManual: {
    level: -10, room: 0.3, hall: 0.3, max: 2,
    make(v) {
      // Handle, hinges, then the full weight against the stop.
      relay(v, 0, 0.7, 1.7);
      v.modal({ at: 0.01, f: 330, set: PLATE, d: 0.2, g: 0.14 });
      groan(v, 0.08, 74, 112, 0.62, 2.6);
      air(v, 0.1, 230, 420, 0.2, 0.2, 0.3, 1.5);
      thud(v, 0.76, 60, 0.42, 1.1);
      v.modal({ at: 0.762, f: 172, set: PLATE, d: 0.75, g: 0.3 });
      relay(v, 0.8, 0.4, 1.5);
    },
  },
  denied: {
    level: -7, room: 0.14, max: 1, gap: 0.2,
    make(v) {
      // The lock tries twice and falls back.
      for (const at of [0, 0.15]) {
        relay(v, at, 0.55, 1.9);
        v.tone({ at: at + 0.008, f: note(1), wave: 'sawtooth', a: 0.004, h: 0.06, d: 0.045, g: 0.6, into: v.filter('lowpass', 620, 1.2) });
        v.tone({ at: at + 0.008, f: note(13) * 1.01, wave: 'square', a: 0.004, h: 0.06, d: 0.04, g: 0.14, into: v.filter('lowpass', 900, 0.8) });
      }
    },
  },
  unlock: {
    level: -5.5, room: 0.2, hall: 0.08, max: 2,
    make(v) {
      relay(v, 0, 0.65, 1.3);
      v.noise({ at: 0.03, f: 1500, to: 900, q: 2.4, a: 0.01, h: 0.03, d: 0.05, g: 0.3 });
      v.modal({ at: 0.03, f: 760, set: BAR, d: 0.12, g: 0.06 });
      thud(v, 0.115, 92, 0.14, 0.8);
      relay(v, 0.117, 0.6, 1.6);
    },
  },

  panelOpen: {
    level: -5, room: 0.2, max: 1,
    make(v) {
      relay(v, 0, 0.5, 1.1);
      groan(v, 0.03, 168, 214, 0.17, 0.5);
      v.modal({ at: 0.2, f: 420, set: PLATE, d: 0.16, g: 0.16 });
      thud(v, 0.2, 120, 0.09, 0.35);
      v.tone({ at: 0.18, f: 100, wave: 'mains', a: 0.12, h: 0.05, d: 0.5, g: 0.22 });
    },
  },
  feedOn: {
    level: -4.5, room: 0.22, hall: 0.08, max: 2,
    make(v) {
      // A knife switch thrown home, and the load coming on behind it.
      relay(v, 0, 0.35, 0.9);
      relay(v, 0.05, 1, 1.7);
      v.noise({ at: 0.047, src: 'crackle', type: 'highpass', f: 1800, q: 0.5, a: 0.001, h: 0.02, d: 0.07, g: 0.9 });
      v.tone({ at: 0.06, f: 100, wave: 'mains', a: 0.05, h: 0.08, d: 0.42, g: 0.42 });
      v.tone({ at: 0.06, f: 62, to: 100, glide: 0.16, a: 0.03, d: 0.3, g: 0.3 });
    },
  },
  feedOff: {
    level: -1.5, room: 0.22, hall: 0.08, max: 2,
    make(v) {
      relay(v, 0, 0.85, 1.9);
      v.noise({ at: 0.004, src: 'crackle', type: 'highpass', f: 1200, q: 0.5, a: 0.001, h: 0.01, d: 0.05, g: 0.7 });
      v.tone({ at: 0.004, f: 100, to: 41, glide: 0.34, wave: 'mains', a: 0.004, d: 0.36, g: 0.42 });
    },
  },
  zoneUp: {
    level: -6.5, room: 0.22, hall: 0.2, max: 2, gap: 0.3,
    make(v) {
      relay(v, 0, 1, 2.3);
      thud(v, 0.002, 60, 0.3, 0.85);
      const pans = [-0.5, 0.25, -0.12, 0.6, -0.72, 0.42];
      let t = 0.26;
      pans.forEach((p, i) => { tube(v, t, p, 1.15 - i * 0.07, 0.6); t += v.rand(0.14, 0.27); });
      // The hum gathers, then hands over to the room's own.
      v.tone({ at: 0.35, f: 50, wave: 'mains', a: 1.5, h: 0.3, d: 1.5, g: 0.17, into: v.filter('lowpass', 320, 0.6, { to: 1100, at: 0.35, glide: 1.6 }) });
      v.tone({ at: 0.05, f: 34, to: 50, glide: 0.9, a: 0.3, d: 1.6, g: 0.14 });
    },
  },
  zoneDown: {
    level: -10.5, room: 0.18, hall: 0.22, max: 2, gap: 0.3,
    make(v) {
      relay(v, 0, 0.65, 2.1);
      const lp = v.filter('lowpass', 1500, 0.5, { to: 170, glide: 1.7 });
      v.tone({ f: 100, to: 33, glide: 1.7, wave: 'mains', a: 0.01, h: 0.4, d: 1.7, g: 0.62, into: lp });
      v.tone({ f: 100.7, to: 31, glide: 1.6, wave: 'mains', a: 0.01, h: 0.4, d: 1.6, g: 0.36, into: lp });
      v.noise({ src: 'pink', type: 'lowpass', f: 2100, to: 150, glide: 1.6, q: 0.4, a: 0.03, h: 0.45, d: 1.6, g: 0.5 });
      // Tubes ticking as they cool.
      for (const at of [0.9, 1.32, 1.95]) v.modal({ at: at + v.rand(0, 0.14), f: 2900 * v.vary(0.2), set: GLASS, d: 0.035, g: 0.03 });
    },
  },
  blackout: {
    level: -6, room: 0.15, hall: 0.4, max: 1, gap: 0.5,
    make(v) {
      const hot = v.drive(2);
      relay(v, 0, 1, 3.2);
      thud(v, 0, 36, 1.1, 1.2, hot);
      v.noise({ src: 'crackle', type: 'highpass', f: 900, q: 0.5, a: 0.001, h: 0.05, d: 0.3, g: 1 });
      const lp = v.filter('lowpass', 2400, 0.6, { to: 60, glide: 2.2 });
      v.tone({ f: 100, to: 22, glide: 2.4, wave: 'mains', a: 0.004, h: 0.05, d: 2.6, g: 1, into: lp });
      v.tone({ f: 151, to: 30, glide: 2.2, wave: 'sawtooth', a: 0.004, h: 0.05, d: 2.3, g: 0.3, into: lp });
      v.noise({ src: 'pink', type: 'lowpass', f: 3600, to: 90, glide: 1.9, q: 0.4, a: 0.01, h: 0.05, d: 2.3, g: 0.7 });
      // Breakers falling out one after another, further and further off.
      [0.21, 0.46, 0.83, 1.4].forEach((at, i) => {
        const far = v.pan([-0.5, 0.55, -0.7, 0.2][i]!, v.filter('lowpass', 1700 / (i + 1), 0.5));
        thud(v, at, 58 - i * 5, 0.4, 0.6 - i * 0.11, far);
      });
    },
  },

  droneWake: {
    level: -6.5, group: 'alert', room: 0.2, hall: 0.14, max: 3, gap: 0.12,
    make(v) {
      // Three seconds, the same as the machine takes: latch, spin-up, self-test, ready.
      relay(v, 0, 0.6, 1.2);
      const rotor = v.tremolo(3, 0.7, { to: 21, glide: 2.5 });
      v.noise({ at: 0.12, src: 'pink', f: 170, to: 760, glide: 2.4, q: 1.3, a: 1.5, h: 0.9, d: 0.6, g: 0.75, into: rotor });
      v.tone({ at: 0.12, f: note(-5), to: note(19), glide: 2.35, wave: 'soft', a: 1.1, h: 1.2, d: 0.65, g: 0.32, into: rotor });
      for (const [at, f] of [[0.62, 1300], [0.86, 1300], [1.55, 1750]] as const) click(v, at, f, 0.28, 0.018);
      v.fm({ at: 2.34, f: note(39), ratio: 1, index: 0.5, a: 0.03, h: 0.08, d: 0.22, g: 0.2 });
      v.fm({ at: 2.62, f: note(36), ratio: 1, index: 0.5, a: 0.03, h: 0.1, d: 0.5, g: 0.2 });
    },
  },
  droneLand: {
    level: -7, room: 0.25, hall: 0.12, max: 3, gap: 0.12,
    make(v) {
      const rotor = v.tremolo(20, 0.7, { to: 3, glide: 0.95 });
      v.noise({ src: 'pink', f: 700, to: 130, glide: 0.95, q: 1.2, a: 0.03, h: 0.25, d: 0.8, g: 0.8, into: rotor });
      v.tone({ f: note(19), to: note(-6), glide: 0.95, wave: 'soft', a: 0.03, h: 0.2, d: 0.85, g: 0.34, into: rotor });
      thud(v, 0.93, 88, 0.17, 0.7);
      v.modal({ at: 0.93, f: 540, set: PLATE, d: 0.14, g: 0.11 });
      v.modal({ at: 1.03, f: 590, set: PLATE, d: 0.08, g: 0.05 });
      relay(v, 1.22, 0.3, 1.1);
    },
  },
  // Two notes, the second bending up, like someone saying "hm?".
  moodSuspicious: {
    level: -7, room: 0.14, hall: 0.12, max: 2, gap: 0.12, group: 'alert',
    make(v) {
      v.fm({ f: note(43), to: note(43.4), ratio: 2, index: 0.7, indexTo: 0.25, a: 0.012, h: 0.05, d: 0.09, g: 0.5 });
      v.fm({ at: 0.17, f: note(46), to: note(53), glide: 0.17, ratio: 2, index: 0.5, indexTo: 0.8, a: 0.016, h: 0.1, d: 0.16, g: 0.6 });
      v.noise({ f: note(43) * 2, q: 3, a: 0.012, d: 0.1, g: 0.12 });
      v.noise({ at: 0.17, f: note(46) * 2, to: note(53) * 2, q: 3, a: 0.016, h: 0.06, d: 0.15, g: 0.14 });
    },
  },
  // A slow ticking sweep, left and right.
  moodSearch: {
    level: -4, room: 0.12, hall: 0.2, max: 2, gap: 0.12, group: 'alert',
    make(v) {
      for (let i = 0; i < 5; i++) {
        const side = v.pan(i % 2 ? 0.55 : -0.55), at = i * 0.27, f = i % 2 ? 2050 : 2700;
        v.noise({ at, f: f * 1.7, q: 1.5, a: 0.0008, d: 0.016, g: 0.4, into: side });
        v.modal({ at, f, set: BAR, d: 0.13, g: 0.36, into: side });
        v.tone({ at, f: 330, to: 240, glide: 0.02, d: 0.03, g: 0.3, into: side });
      }
      v.noise({ src: 'pink', f: 2200, to: 3900, glide: 1.1, q: 7, a: 0.4, h: 0.3, d: 0.6, g: 0.22 });
    },
  },
  // Hard, wide and falling.
  moodChase: {
    level: -9, room: 0.1, hall: 0.2, max: 2, gap: 0.15, group: 'alert',
    make(v) {
      const lp = v.filter('lowpass', 5200, 1.1, { to: 520, glide: 0.5, into: v.drive(4) });
      for (const [n, g] of [[36, 0.4], [37, 0.36], [42, 0.34], [24, 0.4]] as const) {
        v.tone({ f: note(n), to: note(n - 11), glide: 0.46, wave: 'sawtooth', a: 0.002, h: 0.12, d: 0.55, g, into: lp });
      }
      v.noise({ type: 'lowpass', f: 7000, to: 900, glide: 0.12, q: 0.5, a: 0.0008, d: 0.13, g: 0.8 });
      thud(v, 0, 52, 0.5, 1.1);
      v.modal({ f: 445, set: PLATE, d: 0.3, g: 0.12 });
    },
  },
  // Lets go: two soft notes down to the building's own note.
  moodReturn: {
    level: -10, room: 0.16, hall: 0.2, max: 2, gap: 0.15,
    make(v) {
      v.tone({ f: note(27), to: note(26.8), wave: 'soft', a: 0.07, h: 0.08, d: 0.3, g: 0.5 });
      v.tone({ at: 0.27, f: note(24), to: note(23.8), wave: 'soft', a: 0.08, h: 0.12, d: 0.7, g: 0.55 });
      v.noise({ at: 0.1, src: 'pink', f: 520, to: 200, q: 0.7, a: 0.16, d: 0.7, g: 0.26 });
    },
  },
  // The lens snaps to, a shutter falls, and a reed holds on you.
  camera: {
    level: -4, room: 0.14, hall: 0.14, max: 2, gap: 0.2, group: 'alert',
    make(v) {
      servo(v, 0, 330, 560, 0.12, 0.34);
      click(v, 0.12, 3800, 0.8, 0.012);
      click(v, 0.165, 2700, 0.9, 0.018);
      v.modal({ at: 0.165, f: 1180, set: BOX, d: 0.05, g: 0.3 });
      const reed = v.filter('bandpass', 1500, 1.1);
      v.tone({ at: 0.21, f: note(37), wave: 'reed', a: 0.01, h: 0.2, d: 0.1, g: 0.55, into: reed });
      v.tone({ at: 0.21, f: note(38) * 0.99, wave: 'reed', a: 0.01, h: 0.2, d: 0.1, g: 0.4, into: reed });
    },
  },
  // The clamp closes. Then nothing: the mix goes silent around it too.
  caught: {
    level: 1, max: 1, gap: 0.5, group: 'front',
    make(v) {
      const hot = v.drive(5);
      v.noise({ type: 'lowpass', f: 9000, to: 700, glide: 0.1, q: 0.5, a: 0.0008, d: 0.24, g: 0.9, into: hot });
      thud(v, 0, 41, 0.5, 1.2, hot);
      v.modal({ f: 214, set: PLATE, d: 0.5, g: 0.34, into: hot });
      for (const n of [12, 13, 18]) v.tone({ f: note(n), to: note(n - 3), wave: 'sawtooth', a: 0.001, h: 0.1, d: 0.6, g: 0.2, into: hot });
      relay(v, 0.105, 1.3, 1.9);
      v.modal({ at: 0.107, f: 388, set: PLATE, d: 0.4, g: 0.3 });
      v.gate(0.29, 0.012);
    },
  },

  pickup: {
    level: -8, room: 0.12, max: 2,
    make(v) {
      v.noise({ src: 'pink', f: 1300, q: 0.7, a: 0.02, d: 0.07, g: 0.3 });
      for (const [at, f, g] of [[0.035, 2100, 1], [0.075, 2650, 0.6], [0.12, 1850, 0.45]] as const) {
        v.modal({ at: at + v.rand(0, 0.01), f: f * v.vary(0.05), set: BAR, d: 0.07, g: 0.3 * g });
        v.noise({ at, f: 3700, q: 1, d: 0.008, g: 0.3 * g });
      }
      v.tone({ at: 0.03, f: 210, to: 140, glide: 0.03, d: 0.06, g: 0.35 });
    },
  },
  card: {
    level: -3.5, room: 0.14, max: 1,
    make(v) {
      v.noise({ f: 2900, to: 4400, q: 1, a: 0.012, d: 0.04, g: 0.35 });
      click(v, 0.05, 2300, 0.7, 0.014);
      v.modal({ at: 0.05, f: 1240, set: BOX, d: 0.035, g: 0.32 });
      click(v, 0.13, 1700, 0.45, 0.012);
      v.tone({ at: 0.13, f: 300, to: 190, glide: 0.03, d: 0.08, g: 0.3 });
    },
  },
  // In front of the pause filter, because the wrist device pauses the game as the paper comes up.
  log: {
    level: -8, max: 1, group: 'front',
    make(v) {
      // Paper lifted, turned and flattened.
      const crease = v.tremolo(43, 0.8, { to: 19, glide: 0.4 });
      v.noise({ f: 2300, to: 3900, glide: 0.2, q: 0.8, a: 0.05, h: 0.05, d: 0.16, g: 0.5, into: crease });
      v.noise({ at: 0.16, f: 4300, to: 1700, glide: 0.22, q: 0.7, a: 0.03, h: 0.04, d: 0.16, g: 0.4, into: crease });
      v.noise({ at: 0.36, src: 'pink', type: 'lowpass', f: 1300, a: 0.004, d: 0.06, g: 0.5 });
      v.tone({ at: 0.36, f: 180, to: 120, glide: 0.03, a: 0.003, d: 0.06, g: 0.3 });
    },
  },
  tileTurn: {
    level: -4, max: 3, gap: 0.03, loose: 1, room: 0.06,
    make(v) {
      const p = v.vary(0.05);
      click(v, 0, 2900 * p, 0.4, 0.008);
      click(v, 0.042, 1900 * p, 0.8, 0.014);
      v.modal({ at: 0.042, f: 720 * p, set: BOX, d: 0.035, g: 0.3 });
    },
  },
  circuitDone: {
    level: -8.5, room: 0.2, hall: 0.14, max: 1,
    make(v) {
      // The current runs down the line, contact by contact, into the transformer.
      [0, 0.13, 0.235, 0.32, 0.39].forEach((at, i) => relay(v, at, 0.4 + i * 0.08, 1 + i * 0.16));
      thud(v, 0.47, 62, 0.3, 0.8);
      const lp = v.filter('lowpass', 240, 0.6, { to: 900, at: 0.45, glide: 0.5 });
      v.tone({ at: 0.45, f: 100, wave: 'mains', a: 0.16, h: 0.35, d: 1, g: 0.5, into: lp });
      v.tone({ at: 0.45, f: note(19), wave: 'mains', a: 0.3, h: 0.25, d: 0.9, g: 0.24, into: lp });
    },
  },
  key: {
    level: -3, max: 3, gap: 0.03, loose: 1,
    make(v) {
      const p = v.vary(0.05);
      click(v, 0, 2100 * p, 0.7, 0.01);
      v.modal({ f: 540 * p, set: BOX, d: 0.03, g: 0.35 });
      click(v, 0.055, 2700 * p, 0.22, 0.007);
    },
  },
  keyGood: {
    level: -8.5, room: 0.14, hall: 0.06, max: 1,
    make(v) {
      v.tone({ f: note(24), wave: 'reed', a: 0.006, h: 0.09, d: 0.07, g: 0.34, into: v.filter('lowpass', 1500, 0.7) });
      v.tone({ at: 0.14, f: note(31), wave: 'reed', a: 0.006, h: 0.11, d: 0.16, g: 0.34, into: v.filter('lowpass', 1500, 0.7) });
      relay(v, 0.3, 0.8, 1.5);
      thud(v, 0.302, 90, 0.13, 0.55);
    },
  },
  keyBad: {
    level: -8.5, room: 0.12, max: 1,
    make(v) {
      const lp = v.filter('lowpass', 1100, 1);
      for (const at of [0, 0.17]) {
        v.tone({ at, f: note(13), wave: 'reed', a: 0.004, h: 0.08, d: 0.05, g: 0.42, into: lp });
        v.tone({ at, f: note(14) * 0.985, wave: 'reed', a: 0.004, h: 0.08, d: 0.05, g: 0.38, into: lp });
      }
      relay(v, 0.33, 0.35, 1.8);
    },
  },
  laserOff: {
    level: -7, room: 0.2, hall: 0.2, max: 1,
    make(v) {
      // High voltage letting go.
      const fizz = v.tremolo(100, 0.85, { to: 34, glide: 0.7 });
      v.tone({ f: 1590, to: 118, glide: 0.72, wave: 'triangle', a: 0.004, h: 0.05, d: 0.75, g: 0.42, into: fizz });
      v.tone({ f: 2391, to: 171, glide: 0.66, a: 0.004, h: 0.03, d: 0.6, g: 0.16 });
      v.noise({ src: 'crackle', f: 3800, to: 900, glide: 0.6, q: 0.5, a: 0.002, h: 0.12, d: 0.6, g: 1.4 });
      relay(v, 0.02, 0.6, 1.4);
      relay(v, 0.62, 0.55, 2);
      thud(v, 0.62, 74, 0.2, 0.5);
    },
  },

  crane: {
    level: -6, room: 0.1, hall: 0.4, max: 1, gap: 1,
    make(v) {
      // Contactor, motor taking the load, chain over the sheave, the stop, the swing.
      relay(v, 0, 1, 2.6);
      thud(v, 0.02, 48, 0.5, 1);
      const motor = v.filter('lowpass', 500, 0.8, { to: 1700, at: 0.1, glide: 1.4 });
      const load = v.tremolo(11, 0.4, { to: 14.5, glide: 1.5, into: motor });
      v.tone({ at: 0.1, f: 31, to: note(1), glide: 1.3, wave: 'sawtooth', a: 0.4, h: 3.4, d: 0.8, g: 0.4, into: load });
      v.tone({ at: 0.1, f: 64, to: note(8), glide: 1.3, wave: 'sawtooth', a: 0.5, h: 3.3, d: 0.75, g: 0.34, into: load });
      v.noise({ at: 0.2, src: 'pink', f: 260, to: 520, glide: 1.4, q: 0.6, a: 0.6, h: 3.1, d: 0.8, g: 1.1 });
      let t = 0.75;
      while (t < 4.1) {
        v.modal({ at: t, f: 690 * v.vary(0.12), set: PLATE.slice(0, 5), d: 0.14, g: 0.24 * v.vary(0.4) });
        v.noise({ at: t, f: 2700, q: 1.1, d: 0.016, g: 0.4 });
        t += v.rand(0.15, 0.2);
      }
      groan(v, 1.1, 58, 71, 1.5, 1.8);
      thud(v, 4.35, 40, 0.8, 1.3);
      v.modal({ at: 4.352, f: 148, set: PLATE, d: 1.5, g: 0.34 });
      relay(v, 4.36, 0.9, 2.4);
      groan(v, 4.85, 66, 57, 0.9, 1);
    },
  },
  machine: {
    level: -6, room: 0.24, hall: 0.18, max: 2, gap: 0.3,
    make(v) {
      // Anything with a drum in it: starts, runs unevenly, is let go.
      relay(v, 0, 0.8, 1.6);
      const turn = v.tremolo(2.2, 0.55, { to: 7.5, glide: 1.1 });
      const body = v.filter('lowpass', 340, 0.9, { to: 1500, at: 0.05, glide: 1.2, into: turn });
      v.tone({ at: 0.05, f: 38, to: note(3), glide: 1.1, wave: 'sawtooth', a: 0.25, h: 2.7, d: 1.1, g: 0.5, into: body });
      v.tone({ at: 0.05, f: 77, to: note(15.2), glide: 1.1, wave: 'reed', a: 0.3, h: 2.6, d: 1, g: 0.3, into: body });
      v.noise({ at: 0.1, src: 'pink', f: 320, to: 900, glide: 1.2, q: 0.7, a: 0.5, h: 2.4, d: 1.1, g: 0.7, into: turn });
      let t = 0.55, gap = 0.34;
      while (t < 3.6) {
        thud(v, t, 104 * v.vary(0.06), 0.09, 0.42);
        v.modal({ at: t, f: 470 * v.vary(0.05), set: PLATE.slice(0, 4), d: 0.09, g: 0.12 });
        t += gap; gap = Math.max(0.2, gap * 0.9);
      }
    },
  },
  hideIn: {
    level: -7, room: 0.1, max: 1,
    make(v) {
      v.modal({ f: 350, set: PLATE, d: 0.16, g: 0.2 });
      click(v, 0, 1900, 0.5, 0.014);
      groan(v, 0.04, 210, 176, 0.2, 0.5);
      v.noise({ at: 0.12, src: 'pink', f: 900, to: 600, q: 0.6, a: 0.06, h: 0.03, d: 0.14, g: 0.45 });
      thud(v, 0.36, 98, 0.13, 0.7);
      v.modal({ at: 0.36, f: 290, set: PLATE, d: 0.2, g: 0.18 });
      // Then you hold it.
      breath(v, 0.52, 0.42, 0.3, true);
    },
  },
  hideOut: {
    level: -5.5, room: 0.14, max: 1,
    make(v) {
      click(v, 0, 1700, 0.6, 0.014);
      v.modal({ f: 310, set: PLATE, d: 0.18, g: 0.2 });
      groan(v, 0.03, 172, 205, 0.18, 0.5);
      v.noise({ at: 0.08, src: 'pink', f: 650, to: 1000, q: 0.6, a: 0.05, d: 0.16, g: 0.4 });
      breath(v, 0.2, 0.5, 0.34, false);
    },
  },
  duct: {
    level: -4.5, room: 0.3, hall: 0.2, max: 1,
    make(v) {
      // Sheet steel giving under each knee, with cloth between.
      const tin = v.filter('peaking', 240, 2);
      let t = 0;
      for (let i = 0; i < 5; i++) {
        const f = v.rand(88, 126);
        v.tone({ at: t, f: f * 1.25, to: f, glide: 0.07, wave: 'soft', a: 0.006, d: 0.28, g: 0.55, into: tin });
        v.modal({ at: t, f: f * 2.3, set: PLATE, d: 0.24, g: 0.12, a: 0.004, spread: 0.05, into: tin });
        v.noise({ at: t + 0.09, src: 'pink', f: 1100 * v.vary(0.2), q: 0.7, a: 0.04, d: 0.12, g: 0.24 });
        t += v.rand(0.2, 0.28);
      }
    },
  },
  valve: {
    level: -6, room: 0.15, hall: 0.3, max: 1,
    make(v) {
      // Three pulls on a seized wheel, then the line fills.
      [0, 0.42, 0.8].forEach((at, i) => {
        relay(v, at, 0.35, 1.5);
        groan(v, at + 0.02, 118 + i * 16, 156 + i * 20, 0.32, 2);
      });
      thud(v, 1.2, 56, 0.4, 0.8);
      v.noise({ at: 0.85, src: 'pink', f: 480, to: 1250, glide: 0.9, q: 0.7, a: 0.5, h: 0.35, d: 1.1, g: 0.9 });
      v.noise({ at: 0.95, src: 'white', type: 'highpass', f: 3400, q: 0.4, a: 0.5, h: 0.2, d: 0.9, g: 0.09 });
      const pipe = v.tremolo(8.5, 0.5);
      v.tone({ at: 1.1, f: 71, to: 94, glide: 0.8, wave: 'soft', a: 0.25, h: 0.3, d: 0.9, g: 0.5, into: pipe });
    },
  },
  primed: {
    level: -7, room: 0.15, hall: 0.34, max: 1,
    make(v) {
      // Pumps take up one after another until the water moves as one.
      [0, 0.34, 0.62, 0.86, 1.08].forEach((at, i) => {
        thud(v, at, 50 + i * 5, 0.26, 0.75);
        v.noise({ at: at + 0.02, src: 'pink', f: 380 + i * 90, q: 1.1, a: 0.04, d: 0.24, g: 0.5 });
      });
      v.noise({ at: 0.5, src: 'pink', type: 'lowpass', f: 260, to: 1100, glide: 1, q: 0.5, a: 0.8, h: 0.3, d: 1.2, g: 0.8 });
      v.tone({ at: 0.8, f: note(7), to: note(12), glide: 0.7, wave: 'mains', a: 0.5, h: 0.3, d: 1.2, g: 0.45, into: v.filter('lowpass', 700) });
      relay(v, 1.42, 0.7, 2);
    },
  },
  reactorStart: {
    level: -1, room: 0.08, hall: 0.4, max: 1, gap: 2,
    make(v) {
      const hot = v.drive(2);
      // Breakers close.
      [0, 0.3, 0.52].forEach((at, i) => { relay(v, at, 0.9, 2.4 + i * 0.3); thud(v, at, 46 - i * 3, 0.6, 0.9); });
      // The rotor comes up, an octave and a half of iron, and for an instant everything stops.
      const lp = v.filter('lowpass', 200, 0.8, { to: 3000, at: 0.4, glide: 3.4, into: hot });
      const beat = v.tremolo(2.5, 0.5, { to: 14, glide: 3.9, into: lp });
      v.tone({ at: 0.4, f: note(-19), to: note(0), glide: 3.4, wave: 'sawtooth', a: 3, h: 0.36, d: 0.1, g: 0.3, into: beat });
      v.tone({ at: 0.4, f: note(-7.1), to: note(12.06), glide: 3.4, wave: 'sawtooth', a: 3.1, h: 0.26, d: 0.1, g: 0.26, into: beat });
      v.noise({ at: 0.4, src: 'pink', type: 'lowpass', f: 120, to: 1400, glide: 3.4, q: 0.5, a: 3.1, h: 0.25, d: 0.1, g: 0.6, into: hot });
      v.tone({ at: 0.9, f: 210, to: 1180, glide: 2.8, wave: 'triangle', a: 2.7, h: 0.15, d: 0.1, g: 0.1 });
      // It arrives on the second pulse of the escape music, and something answers in the building's own key.
      thud(v, 4, 29, 1.9, 1.3, hot);
      thud(v, 4, 58, 1.1, 1, hot);
      v.modal({ at: 4, f: 98, set: PLATE, d: 2.6, g: 0.34 });
      v.noise({ at: 4, type: 'lowpass', f: 5200, to: 300, glide: 0.9, q: 0.4, a: 0.002, d: 1.2, g: 0.4 });
      v.tone({ at: 4.02, f: 50, wave: 'mains', a: 0.9, h: 0.9, d: 2.4, g: 0.4, into: v.filter('lowpass', 1000) });
      for (const [n, at, g] of [[12, 4.02, 0.3], [19, 4.1, 0.26], [25, 4.25, 0.2], [31, 4.45, 0.17]] as const) {
        v.tone({ at, f: note(n), wave: 'soft', a: 0.6, h: 0.8, d: 2.6, g });
        v.tone({ at, f: note(n) * 1.004, wave: 'soft', a: 0.7, h: 0.7, d: 2.5, g: g * 0.8 });
      }
    },
  },
  // The building shifts, a long way down. Meant to be felt under the escape music, not to interrupt it.
  rumble: {
    level: -18, room: 0.06, hall: 0.3, max: 2, gap: 0.6, loose: 1.5,
    make(v) {
      const p = v.vary(0.1), roll = v.tremolo(6.5 * p, 0.6, { to: 3.4, glide: 1.4 });
      v.noise({ src: 'brown', type: 'lowpass', f: 95 * p, to: 58, q: 0.6, a: 0.32, h: 0.4, d: 1.3, g: 0.75, into: roll });
      v.tone({ f: 47 * p, to: 33, glide: 1.5, a: 0.28, h: 0.35, d: 1.2, g: 0.2, into: roll });
      // The part a small speaker can carry.
      v.noise({ src: 'pink', f: 190 * p, to: 120, q: 0.7, a: 0.36, h: 0.3, d: 1.1, g: 1.5, into: roll });
      // Something loose on a shelf, off to one side.
      const side = v.pan(v.rand(-0.7, 0.7));
      let t = v.rand(0.3, 0.42);
      for (let i = 0; i < 4; i++) {
        const g = v.rand(0.5, 1) * (1 - i * 0.17);
        v.modal({ at: t, f: v.rand(430, 720), set: PLATE.slice(0, 5), d: v.rand(0.07, 0.16), g: 0.28 * g, spread: 0.05, into: side });
        v.noise({ at: t, f: 2600, q: 1.1, d: 0.01, g: 0.1 * g, into: side });
        t += v.rand(0.07, 0.21);
      }
      // Then grit coming down from the ceiling.
      const dust = v.pan(v.rand(-0.5, 0.5));
      t = v.rand(0.62, 0.75);
      while (t < 1.55) {
        v.noise({ at: t, f: v.rand(2400, 5600), q: 1.4, a: 0.0008, d: v.rand(0.008, 0.024), g: v.rand(0.07, 0.24) * (1.75 - t), into: dust });
        t += v.rand(0.02, 0.075);
      }
    },
  },
  liftCall: {
    level: -7.5, room: 0.14, hall: 0.4, max: 1, gap: 1,
    make(v) {
      // The button, then a long way up, something starts to move.
      click(v, 0, 1700, 0.6, 0.016);
      relay(v, 0.05, 0.6, 1.3);
      relay(v, 0.62, 0.7, 2.6);
      thud(v, 0.64, 39, 0.9, 1);
      const shaft = v.filter('lowpass', 360, 0.7, { to: 1050, at: 0.8, glide: 3 });
      const slow = v.tremolo(5.2, 0.35, { to: 7.5, glide: 3, into: shaft });
      v.tone({ at: 0.8, f: 28, to: note(-2), glide: 1.8, wave: 'sawtooth', a: 1, h: 1.7, d: 1.6, g: 0.42, into: slow });
      v.tone({ at: 0.8, f: 57, to: note(10.1), glide: 1.8, wave: 'sawtooth', a: 1.1, h: 1.6, d: 1.5, g: 0.45, into: slow });
      v.noise({ at: 0.9, src: 'pink', f: 260, to: 480, q: 0.5, glide: 2.4, a: 1.3, h: 1.3, d: 1.5, g: 1 });
      groan(v, 1.25, 49, 60, 1.4, 2);
      for (const at of [1.5, 2.32, 3.12, 3.9]) {
        v.modal({ at, f: 210 * v.vary(0.05), set: PLATE.slice(0, 5), d: 0.4, g: 0.2, a: 0.004 });
        thud(v, at, 62, 0.16, 0.28);
      }
    },
  },
  liftHere: {
    level: -4.5, room: 0.16, hall: 0.34, max: 1, gap: 1,
    make(v) {
      const brake = v.filter('lowpass', 900, 0.7, { to: 160, glide: 1 });
      v.tone({ f: 84, to: 30, glide: 1, wave: 'sawtooth', a: 0.12, h: 0.35, d: 0.7, g: 0.6, into: brake });
      v.noise({ src: 'brown', type: 'lowpass', f: 700, to: 140, glide: 1, a: 0.1, h: 0.3, d: 0.8, g: 0.8 });
      groan(v, 0.3, 96, 70, 0.6, 1.4);
      thud(v, 0.98, 41, 0.6, 1.2);
      v.modal({ at: 0.98, f: 156, set: PLATE, d: 0.6, g: 0.16 });
      // A real bell with a tired clapper.
      v.modal({ at: 1.42, f: note(36), set: [[1, 1, 1], [2.01, 0.5, 0.7], [2.74, 0.4, 0.5], [4.1, 0.24, 0.3], [5.4, 0.12, 0.2]], d: 1.5, g: 0.34, a: 0.0015 });
      click(v, 1.42, 2300, 0.25, 0.01);
      air(v, 1.75, 300, 560, 0.15, 0.4, 0.3, 0.7);
      servo(v, 1.75, 66, 88, 0.7, 0.34);
      thud(v, 2.5, 60, 0.3, 0.8);
    },
  },
  // Barely there: a tape head dropping, one low fifth.
  checkpoint: {
    level: -17, room: 0.1, hall: 0.24, max: 1, gap: 0.5,
    make(v) {
      relay(v, 0, 0.3, 1.2);
      relay(v, 0.09, 0.18, 1);
      v.tone({ at: 0.06, f: note(24), wave: 'soft', a: 0.14, h: 0.1, d: 0.9, g: 0.36 });
      v.tone({ at: 0.12, f: note(31), wave: 'soft', a: 0.2, h: 0.05, d: 0.8, g: 0.2 });
    },
  },
  // Steel slats dropping in sequence.
  shutter: {
    level: -8, max: 2, group: 'front',
    make(v) {
      let t = 0;
      for (let i = 0; i < 8; i++) {
        v.noise({ at: t, f: 2500 - i * 150, q: 1, a: 0.0006, d: 0.016, g: 0.3 + i * 0.05 });
        v.modal({ at: t, f: 610 - i * 28, set: PLATE.slice(0, 4), d: 0.045, g: 0.12 });
        t += 0.021;
      }
      thud(v, t, 82, 0.15, 0.85);
      v.modal({ at: t, f: 262, set: PLATE, d: 0.13, g: 0.16 });
    },
  },

  uiMove: { level: -3.5, max: 3, gap: 0.025, loose: 1, group: 'front', make(v) { click(v, 0, 2500 * v.vary(0.05), 0.6, 0.007); } },
  uiSelect: {
    level: -6.5, max: 2, group: 'front',
    make(v) { click(v, 0, 2000, 0.8, 0.012); v.modal({ f: 480, set: BOX, d: 0.035, g: 0.3 }); click(v, 0.06, 2900, 0.35, 0.008); },
  },
  uiBack: {
    level: -6.5, max: 2, group: 'front',
    make(v) { click(v, 0, 2300, 0.4, 0.008); click(v, 0.045, 1350, 0.8, 0.014); v.modal({ at: 0.045, f: 350, set: BOX, d: 0.04, g: 0.3 }); },
  },
  uiOpen: {
    level: -6, max: 2, group: 'front',
    make(v) { v.noise({ f: 1100, to: 2700, q: 1.3, a: 0.03, d: 0.05, g: 0.3 }); click(v, 0.075, 2200, 0.7, 0.012); v.modal({ at: 0.075, f: 560, set: BOX, d: 0.04, g: 0.28 }); },
  },
  uiClose: {
    level: -6.5, max: 2, group: 'front',
    make(v) { v.noise({ f: 2500, to: 1000, q: 1.3, a: 0.02, d: 0.055, g: 0.3 }); click(v, 0.07, 1500, 0.75, 0.014); v.modal({ at: 0.07, f: 390, set: BOX, d: 0.045, g: 0.28 }); },
  },
  // The doors shut behind you. One struck string, left to die.
  ending: {
    level: -7.5, hall: 0.5, max: 1, gap: 1, group: 'world',
    make(v) {
      thud(v, 0, 44, 0.9, 1.1);
      v.modal({ f: 138, set: PLATE, d: 1.2, g: 0.18 });
      for (let i = 1; i <= 9; i++) {
        v.tone({ at: 0.03, f: note(0) * i * Math.sqrt(1 + 0.0004 * i * i), a: 0.004, d: 5.2 / (0.7 + i * 0.3), g: 0.4 / i ** 0.75 });
        v.tone({ at: 0.03, f: note(0.03) * i * Math.sqrt(1 + 0.0004 * i * i), a: 0.004, d: 4.6 / (0.7 + i * 0.3), g: 0.28 / i ** 0.75 });
      }
    },
  },
};

// ------------------------------------------------------------ playing them

const STEPS: ReadonlySet<SfxId> = new Set(['step', 'stepRun', 'stepGrate']);
interface Live { id: SfxId; voice: Voice; tail: AudioNode[]; end: number; dying: boolean }

export class SfxPlayer {
  private live: Live[] = [];
  private walked = 0;
  private left = false;
  private readonly last = new Map<SfxId, number>();
  constructor(private readonly mix: Mix) {}

  get count(): number { return this.live.length; }

  play(id: SfxId, t: number, o: { gain?: number; pan?: number; rate?: number } = {}): void {
    const d = SFX[id], k = this.mix.kit;
    if (!d || (o.gain ?? 1) <= 0.0005) return;
    const before = this.last.get(id) ?? -1e9;
    if (t - before < (d.gap ?? 0.04)) return;
    this.last.set(id, t);

    const same = this.live.filter((l) => l.id === id && !l.dying && l.end > t);
    if (same.length >= (d.max ?? 2)) this.kill(same[0]!, t);
    if (id === 'caught') {
      for (const l of this.live) this.kill(l, t);
      this.mix.duck('world', 0, t, 1.5, 1.6, 0.006);
      this.mix.duck('alert', 0, t, 1.5, 1.6, 0.006);
      this.mix.duck('music', 0, t, 1.5, 1.8, 0.006);
    } else if (id === 'moodChase') { this.mix.duck('music', db(-7), t, 0.35, 0.9); this.mix.duck('world', db(-6), t, 0.4, 0.8); }
    else if (id === 'moodSuspicious' || id === 'camera') { this.mix.duck('music', db(-9), t, 0.45, 1); this.mix.duck('world', db(-7), t, 0.45, 0.7); }
    else if (id === 'moodSearch') { this.mix.duck('music', db(-6), t, 0.4, 1); this.mix.duck('world', db(-4), t, 0.4, 0.7); }
    else if (id === 'reactorStart') this.mix.duck('music', db(-12), t, 3.9, 3);

    let rate = o.rate ?? 1, pan = o.pan ?? 0, tread = 1;
    if (STEPS.has(id)) {
      // Left foot, right foot. On a long walk they sink back a little; stop, and the next step is plain again.
      this.walked = t - before > 1.2 ? 0 : this.walked + 1;
      this.left = !this.left;
      rate *= this.left ? 1.035 : 0.97;
      pan += this.left ? -0.07 : 0.07;
      tread = db(-2 * Math.min(1, this.walked / 24));
    }
    const v = new Voice(k, t, Math.max(0.25, Math.min(4, rate)));
    const wild = d.loose ? db((k.rnd() * 2 - 1) * d.loose) : 1;
    // A warning from across the room is still a warning.
    const near = d.group === 'alert' ? (o.gain ?? 1) ** 0.5 : o.gain ?? 1;
    const level = k.gain(db(d.level) * near * wild * tread);
    v.out.connect(level);
    const tail: AudioNode[] = [v.out, level];
    const place = k.pan(pan, this.mix[d.group ?? 'world']);
    level.connect(place);
    tail.push(place);
    if (d.group !== 'front') {
      if (d.room) tail.push(this.send(place, d.room, this.mix.room));
      if (d.hall) tail.push(this.send(place, d.hall, this.mix.hall));
    }
    d.make(v);
    v.finish();
    this.live.push({ id, voice: v, tail, end: v.end, dying: false });
  }
  private send(from: AudioNode, g: number, to: AudioNode): GainNode {
    const s = this.mix.kit.gain(g, to);
    from.connect(s);
    return s;
  }
  private kill(l: Live, t: number): void {
    if (l.dying) return;
    l.dying = true;
    l.voice.out.gain.cancelScheduledValues(t);
    l.voice.out.gain.setTargetAtTime(0, t, 0.006);
    l.end = Math.min(l.end, t + 0.06);
  }
  /** Let go of everything in the building. The interface keeps its own sounds. */
  hush(t: number): void { for (const l of this.live) if (SFX[l.id].group !== 'front') this.kill(l, t); }
  /** Unhook everything that has finished. */
  sweep(t: number): void {
    this.live = this.live.filter((l) => {
      if (l.end + 0.05 > t) return true;
      for (const n of l.tail) n.disconnect();
      return false;
    });
  }
}
