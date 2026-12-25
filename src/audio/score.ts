// The score. Written, not random: G Phrygian over the building's own hum, voices led by step, with small choices
// left open so a loop never repeats exactly. The machines' falling third (B-flat to G) is the seed of all of it:
// the title sings it, the alarm shouts it, the escape inverts it.
//
// G Phrygian is also C minor heard from its fifth. For the whole game G feels like home. Only the last chord of
// the Blackout ending, C major, shows that it was waiting to go somewhere.
import { bowed, breathe, drum, felt, horn, pad, pluck, shiver, tick } from './instruments';
import { PLATE, type Voice, db, note } from './kit';
import type { Part, TrackId } from './music';
import { breath } from './sfx';

/** [beat, pitch, loudness] */
type Tune = readonly (readonly [number, number, number])[];
const pick = <T>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))]!;
/** A knock from somewhere else in the building. */
const faraway = (v: Voice, f: number, g: number): void => {
  const lp = v.filter('lowpass', 420, 0.6);
  v.modal({ f, set: PLATE, d: 1.4, g: g * 0.5, a: 0.006, into: lp });
  v.tone({ f: f * 0.62, to: f * 0.5, glide: 0.2, a: 0.006, d: 0.7, g, into: lp });
};

// ------------------------------------------------------------ title: eight chords of eight seconds, about a minute
const TITLE: { chord: readonly number[]; tune: Tune }[] = [
  { chord: [12, 19, 27, 31], tune: [[0, 39, 1], [1.5, 36, 0.8], [5, 31, 0.5]] },               // G minor
  { chord: [12, 20, 27, 32], tune: [[0, 39, 0.9], [1.5, 36, 0.8], [4, 44, 0.65], [6, 43, 0.5]] }, // E-flat over G
  { chord: [12, 20, 24, 29], tune: [[0, 41, 0.8], [1.5, 39, 0.6], [3, 36, 0.7]] },             // C minor over G
  { chord: [12, 20, 25, 29], tune: [[1, 37, 0.8], [4.5, 36, 0.5]] },                           // A-flat over G
  { chord: [13, 20, 24, 29], tune: [[0, 41, 0.7], [1.5, 37, 0.7], [5, 44, 0.5]] },             // A-flat major seventh
  { chord: [10, 20, 25, 29], tune: [[1, 41, 0.6], [3, 39, 0.5], [4.5, 37, 0.6]] },             // F minor seventh
  { chord: [8, 19, 24, 27], tune: [[0, 36, 0.7], [1.5, 31, 0.6], [5, 34, 0.4]] },              // E-flat major seventh
  { chord: [7, 17, 22, 25], tune: [[0, 37, 0.7], [1.5, 34, 0.5], [4, 31, 0.5], [6, 32, 0.35]] }, // D half-diminished
];
const title: Part[] = [
  {
    name: 'pads', level: db(-13),
    write: ({ k, t, play }) => {
      if (k % 64) return;
      const c = TITLE[(k / 64) % 8]!;
      play(t, 0.5, (v) => pad(v, c.chord, { a: k ? 2.6 : 1.6, h: k ? 5.2 : 6.2, d: 3, g: 0.3, dark: 340, open: 860 }));
      play(t, 0.2, (v) => v.tone({ f: note(c.chord[0]! - 12), a: 2.2, h: 5.4, d: 2.6, g: 0.08, even: true }));
    },
  },
  {
    name: 'figure', level: db(-12),
    write: ({ k, t, rnd, play }) => {
      if (k % 64) return;
      const pass = Math.floor(k / 512) % 3, c = TITLE[(k / 64) % 8]!;
      c.tune.forEach(([beat, n, g], i) => {
        if (i > 1 && rnd() < 0.18) return;
        const at = t + beat + rnd() * 0.05, side = (n - 37) / 22;
        // Second time round the tune is bowed on steel, third time it sinks an octave and thins out.
        if (pass === 1 && i === 0) play(at, 0.7, (v) => bowed(v, n, 0.13 * g, { a: 1.1, d: 3.6, pan: -side }));
        else if (pass === 2 && i !== 1) play(at, 0.55, (v) => felt(v, n - 12, 0.3 * g, { pan: side, long: 1.3 }));
        else if (pass !== 2) play(at, 0.5, (v) => felt(v, n, 0.34 * g * (0.9 + rnd() * 0.2), { pan: side }));
      });
    },
  },
  {
    name: 'pulse', level: db(-14),
    write: ({ k, t, rnd, play }) => {
      if (k % 32 === 0) play(t, 0, (v) => breathe(v, 0.26));
      if (k % 96 === 80 && rnd() < 0.7) play(t + rnd(), 1, (v) => faraway(v, 68 + rnd() * 40, 0.12));
    },
  },
  {
    name: 'air', level: db(-8),
    write: ({ k, t, play }) => {
      if (k % 64 === 0) play(t, 0.2, (v) => v.noise({ src: 'brown', type: 'lowpass', f: 420, to: 260, q: 0.3, a: 3, h: 5, d: 3, g: 0.1, even: true }));
    },
  },
];

// ------------------------------------------------------------ in play: a bed you notice only when it stops
const BED: readonly (readonly number[])[] = [[19, 24, 27], [20, 24, 32], [20, 25, 29], [17, 24, 29]];
const CLUSTERS: readonly (readonly number[])[] = [[24, 25, 30], [24, 25, 30], [25, 26, 31], [24, 25, 30], [27, 28, 33], [25, 26, 31], [24, 25, 30], [22, 23, 28]];
const game: Part[] = [
  {
    name: 'bed', level: db(-27.5),
    write: ({ k, t, rnd, play }) => {
      if (k % 128 === 0) {
        const i = (k / 128) % 4, a = k ? 5 : 2.5, h = k ? 11 : 13.5;
        play(t, 0.5, (v) => {
          pad(v, BED[i]!, { a, h, d: 5.5, g: 0.46, dark: 420, open: 900, width: 0.8 });
          v.tone({ f: note(i === 2 ? 13 : 12), wave: 'soft', a, h, d: 5.5, g: 0.16, even: true });
        });
      }
      if (k % 32 === 0) play(t, 0, (v) => breathe(v, 0.1));
      if (k % 64 === 24 && rnd() < 0.75) play(t + rnd() * 2, 1, (v) => bowed(v, pick([31, 36, 39, 43, 44], rnd()), 0.07, { a: 2.2, d: 4, pan: rnd() * 1.6 - 0.8 }));
      if (k % 96 === 60 && rnd() < 0.6) play(t + rnd(), 1, (v) => faraway(v, 60 + rnd() * 50, 0.24));
      if (k % 256 === 200) play(t, 0.8, (v) => felt(v, pick([24, 27, 19], rnd()), 0.13, { pan: rnd() - 0.5, long: 1.5 }));
    },
  },
  {
    name: 'suspicion', waits: true, level: db(-9),
    write: ({ k, t, first, rnd, play }) => {
      // Something low, once a second, and a wire drawn tight above it.
      if (first || k % 8 === 0) {
        const strong = k % 16 === 0;
        play(t, 0.15, (v) => {
          v.tone({ f: note(0), a: 0.02, h: 0.05, d: 0.6, g: strong ? 0.28 : 0.18 });
          v.tone({ f: note(strong ? 12 : 13), wave: 'sawtooth', a: 0.02, h: 0.06, d: 0.6, g: strong ? 0.62 : 0.46, into: v.filter('lowpass', 780, 1.6, { to: 240, glide: 0.45 }) });
        });
      }
      if (first || k % 32 === 16) {
        const quick = first ? 0.35 : 1.3, side = rnd() - 0.5;
        play(t, 0.6, (v) => {
          for (const [n, g] of [[60, 0.05], [61, 0.045], [66, 0.024]] as const) {
            v.tone({ f: note(n), a: quick, h: 0.8, d: 3, g, into: v.tremolo(v.rand(3, 5.5), 0.5, { into: v.pan(side + (n - 62) * 0.12) }) });
          }
          v.noise({ f: note(60), q: 12, a: quick, h: 0.6, d: 2.4, g: 0.12 });
        });
      }
    },
  },
  {
    name: 'chase', waits: true, level: db(-10),
    write: ({ k, t, first, rnd, play }) => {
      const s = k % 16, turn = k % 64 >= 56;
      if ([0, 3, 6, 8, 11, 14].includes(s) || (turn && k % 2 === 0)) {
        const g = s === 0 ? 1 : s === 8 ? 0.85 : 0.55;
        play(t, 0.12, (v) => drum(v, s === 0 || s === 8 ? 56 : 78, s === 0 ? 0.32 : 0.2, 0.7 * g));
      }
      if (s === 4 || s === 12) play(t, 0.35, (v) => tick(v, 340, 0.36, 0.16));
      if (k % 2 === 0) play(t, 0.1, (v) => tick(v, k % 4 ? 1900 : 1500, (k % 4 ? 0.1 : 0.17) * (0.8 + rnd() * 0.4), 0.03));
      if (k % 2 === 0) play(t, 0, (v) => pluck(v, s >= 12 && k % 32 >= 16 ? 1 : 0, k % 4 ? 0.3 : 0.42, 520, 0.17));
      if (first || k % 4 === 0) {
        const c = CLUSTERS[Math.floor(k / 4) % 8]!;
        play(t, 0.3, (v) => shiver(v, c, { rate: 13, a: 0.03, h: 0.36, d: 0.3, g: 0.34, bright: 2100 }));
      }
    },
  },
];

// ------------------------------------------------------------ escape: thirty pulses, two minutes, always climbing
/** Every chord a step higher than the last; two registers cross-fade so it never has to come back down. */
const CLIMB: readonly (readonly number[])[] = [[24, 27, 31], [25, 29, 32], [27, 31, 36], [29, 32, 36], [31, 34, 37], [32, 36, 39], [34, 37, 41], [37, 41, 43]];
const EARLY = [0, 0, 0, 1, 0, 0, 3, 1], LATE = [0, 1, 3, 5, 7, 8, 10, 7];
const KICKS: readonly (readonly number[])[] = [[0, 10], [0, 6, 10], [0, 4, 6, 8, 12, 14], [0, 3, 4, 6, 8, 11, 12, 14]];
/** 0 at the restart, 1 when time is nearly gone. Holds there for the relaxed timer and retries. */
const urgency = (k: number): number => Math.min(1, k / (30 * 32));
const escape: Part[] = [
  {
    name: 'engine', level: db(-9.5),
    write: ({ k, t, play }) => {
      const p = k >> 5, x = urgency(k), double = p >= 14;
      if (!double && k % 2) return;
      const root = (p < 8 ? EARLY : LATE)[p % 8]!, s = k % 8, up = s === 3 || s === 6 ? 12 : 0;
      const g = (s === 0 ? 0.6 : 0.42) * (double && k % 2 ? 0.6 : 1) * (0.75 + 0.35 * x);
      play(t, 0.04, (v) => pluck(v, root + up, g, 880 + 1100 * x * x + (s === 0 ? 160 : 0), double ? 0.13 : 0.2));
    },
  },
  {
    name: 'drums', level: db(-8.5),
    write: ({ k, t, rnd, play }) => {
      const p = k >> 5, x = urgency(k), s = k % 16;
      if (k % 256 === 0) play(t, 0.6, (v) => { drum(v, 46, 1.5, 0.9, 0.9); v.modal({ f: 96, set: PLATE, d: 1.8, g: 0.2 }); });
      if (p >= 2) {
        const set = KICKS[p < 8 ? 0 : p < 16 ? 1 : p < 24 ? 2 : 3]!;
        if (set.includes(s)) play(t, 0.1, (v) => drum(v, s % 8 === 0 ? 54 : 74, s === 0 ? 0.32 : 0.2, (s === 0 ? 0.95 : 0.6) * (0.75 + 0.3 * x)));
      } else if (s === 0) play(t, 0.2, (v) => drum(v, 52, 0.4, 0.7, 0.3));
      if (p >= 12 && (s === 4 || s === 12)) play(t, 0.35, (v) => tick(v, 318, 0.42 + 0.2 * x, 0.2));
      // The last pulse of every eight runs ahead of itself.
      if (p % 8 === 7 && k % 32 >= 16) play(t, 0.2, (v) => drum(v, 62 + (k % 16) * 2, 0.12, 0.28 + (k % 16) * 0.03, 0.5));
      const every = p < 8 ? 4 : p < 20 ? 2 : 1;
      if (k % every === 0) {
        const loud = k % 4 === 0 ? (p < 8 ? 0.42 : 0.3) : k % 2 === 0 ? 0.17 : 0.1;
        play(t, 0.08, (v) => tick(v, k % 8 === 0 ? 1450 : 1950, loud * (0.8 + rnd() * 0.3) * (0.7 + 0.6 * x), 0.035));
      }
    },
  },
  {
    name: 'strings', level: db(-9),
    write: ({ k, t, play }) => {
      const p = k >> 5, x = urgency(k), q = p % 8;
      if (k % 32 || p < 3) return;
      const c = CLIMB[q]!, swell = p < 5 ? 1.6 : 0.5;
      const shape = { rate: 7 + 6 * x, a: swell, h: 3.4 - swell, d: 0.9, bright: 900 + 2600 * x };
      play(t, 0.35, (v) => shiver(v, c, { ...shape, g: 0.4 * (0.4 + 0.7 * x) * (1 - 0.55 * (q / 7)) }));
      play(t, 0.35, (v) => shiver(v, c.map((n) => n - 12), { ...shape, g: 0.4 * (0.4 + 0.7 * x) * (0.35 + 0.65 * (q / 7)) }));
    },
  },
  {
    name: 'calls', level: db(-9),
    write: ({ k, t, play }) => {
      const p = k >> 5, x = urgency(k), at = k % 32;
      if (k % 32 === 0) play(t, 0, (v) => breathe(v, 0.26));
      if (p < 6 || (p < 18 && p % 2)) return;
      // The lullaby as a warning; later its answer leans on the half step above home.
      const [a, b] = p < 18 ? [27, 24] : p % 2 ? [25, 24] : [31, 27];
      if (at === 0) play(t, 0.6, (v) => horn(v, a, 0.34 + 0.2 * x, { h: 0.55, d: 0.5, bright: 800 + 1300 * x }));
      if (at === 8) play(t, 0.6, (v) => horn(v, b, 0.34 + 0.2 * x, { h: 1.1, d: 1.2, bright: 700 + 1100 * x }));
    },
  },
  {
    name: 'rise', level: db(-11),
    write: ({ k, t, play }) => {
      if (k % 128 !== 96) return;
      const x = urgency(k);
      play(t, 0.4, (v) => {
        v.noise({ src: 'pink', f: 300, to: 3800, glide: 4, q: 1.6, a: 3.7, d: 0.25, g: 0.3 + 0.35 * x });
        v.tone({ f: note(12), to: note(36), glide: 4, wave: 'sawtooth', a: 3.6, d: 0.2, g: 0.1 + 0.12 * x, into: v.filter('lowpass', 1500) });
      });
    },
  },
];

// ------------------------------------------------------------ surface: open and bright, until it isn't
const SURFACE: { chord: readonly number[]; tune: Tune }[] = [
  { chord: [0, 12, 19, 26, 28], tune: [[0.5, 40, 0.8], [2, 43, 0.6], [3, 38, 0.5]] },   // G major, added ninth
  { chord: [9, 16, 24, 28, 35], tune: [[0, 47, 0.7], [1.5, 45, 0.6], [3, 43, 0.5]] },   // E minor ninth
  { chord: [5, 12, 24, 28, 35], tune: [[0, 43, 0.7], [1.5, 40, 0.6], [3, 36, 0.5]] },   // C, with the raised fourth
  { chord: [7, 14, 24, 26, 31], tune: [[0, 38, 0.7], [1.5, 40, 0.5], [2.5, 43, 0.7]] }, // D suspended
  { chord: [4, 19, 24, 31, 38], tune: [[0, 40, 0.8], [1.5, 38, 0.6], [3, 36, 0.6]] },   // G over B
  { chord: [5, 12, 28, 31, 40], tune: [[0, 47, 0.8], [1.5, 45, 0.6], [2.5, 43, 0.6]] }, // C major ninth
  { chord: [1, 13, 20, 24, 29], tune: [[0, 44, 0.7], [1.5, 43, 0.6], [3, 39, 0.6]] },   // A-flat major seventh: lovely, and from the game
  { chord: [0, 12, 19, 24, 26], tune: [[0, 39, 0.9], [1.5, 36, 0.8]] },                 // home, and the lullaby is under it
];
const AFTER: readonly (readonly number[])[] = [[0, 12, 20, 25], [0, 12, 19, 24]];
const surface: Part[] = [
  {
    name: 'light', level: db(-12.5),
    write: ({ k, t, play }) => {
      if (k % 32) return;
      const p = k / 32, c = SURFACE[p];
      if (c) {
        play(t, 0.6, (v) => pad(v, c.chord, { a: p ? 1.3 : 0.9, h: p ? 2.7 : 3.1, d: 2, g: 0.3, dark: 700, open: 1700, width: 0.8 }));
        for (const [beat, n, g] of c.tune) play(t + beat, 0.6, (v) => felt(v, n, 0.36 * g, { pan: (n - 40) / 14, long: 1.2 }));
      } else {
        play(t, 0.5, (v) => pad(v, AFTER[p % 2]!, { a: 1.6, h: 2.4, d: 2, g: 0.18, dark: 320, open: 620 }));
        if (p % 2 === 0) for (const [at, n] of [[0, 39], [1.5, 36]] as const) play(t + at, 0.8, (v) => felt(v, n, 0.22, { pan: 0.2 }));
      }
    },
  },
  {
    name: 'pulse', level: db(-11),
    write: ({ k, t, play }) => {
      // From the seventh chord on the building's hum is back, swelling every four seconds.
      if (k % 32 || k < 6 * 32) return;
      const g = Math.min(1, 0.3 + (k / 32 - 6) * 0.24);
      play(t, 0.15, (v) => {
        breathe(v, 0.42 * g);
        v.tone({ f: 100, wave: 'mains', a: 1.9, d: 2.1, g: 0.3 * g, into: v.filter('lowpass', 260, 0.6, { to: 1000, glide: 1.9 }) });
      });
    },
  },
];

// ------------------------------------------------------------ blackout: taken away piece by piece
/** Seconds: high buzz gone, strings gone, machines gone, hum gone, then the ladder, then the chord. */
export const BLACKOUT = { buzz: 3, strings: 6, machines: 9, hum: 12, ladder: 13.6, chord: 25.5 } as const;
const blackout: Part[] = [{
  name: 'all', level: db(-9.5),
  write: ({ k, t, rnd, play }) => {
    if (k !== 0) return;
    const B = BLACKOUT;
    // Four layers, four breakers.
    play(t, 0.1, (v) => v.tone({ f: 100, wave: 'sawtooth', a: 0.6, h: B.buzz - 0.6, d: 0.05, g: 0.16, into: v.filter('bandpass', 2500, 0.8) }));
    play(t, 0.4, (v) => pad(v, [19, 24, 27, 31], { a: 0.9, h: B.strings - 1.1, d: 0.35, g: 0.26, dark: 620 }));
    play(t, 0.2, (v) => {
      const turn = v.tremolo(2, 0.7);
      v.noise({ src: 'pink', f: 420, q: 0.7, a: 0.7, h: B.machines - 0.7, d: 0.9, g: 0.34, into: turn });
      v.tone({ f: note(7), wave: 'reed', a: 0.7, h: B.machines - 0.7, d: 0.7, g: 0.12, into: v.filter('lowpass', 380, 0.7, { into: turn }) });
    });
    play(t, 0.1, (v) => {
      const lp = v.filter('lowpass', 900, 0.6, { to: 110, at: B.hum, glide: 1 });
      v.tone({ f: 50, wave: 'mains', a: 0.6, h: B.hum - 0.6, d: 1.1, g: 0.34, into: lp });
      v.tone({ at: B.hum - 0.02, f: 100, to: 34, glide: 1, wave: 'mains', a: 0.02, d: 1.1, g: 0.2, into: lp });
    });
    for (const [at, f, g] of [[B.buzz, 74, 0.3], [B.strings, 66, 0.36], [B.machines, 58, 0.44], [B.hum, 47, 0.6]] as const) {
      play(t + at, 0.7, (v) => { drum(v, f, 0.5, g, 0.9); v.modal({ f: f * 5.2, set: PLATE, d: 0.2, g: g * 0.16 }); });
    }
    // Only someone climbing. Breath and hands keep their own time now, not the building's.
    let at: number = B.ladder, foot = 0;
    while (at < B.chord - 1.7) {
      const far = 1 - ((at - B.ladder) / (B.chord - B.ladder)) * 0.35, f = (foot % 2 ? 236 : 262) * (0.97 + rnd() * 0.06), side = foot % 2 ? 0.2 : -0.2;
      play(t + at, 0.3, (v) => {
        const out = v.pan(side);
        v.modal({ f, set: PLATE.slice(0, 5), d: 0.3, g: 0.26 * far, a: 0.003, into: out });
        v.tone({ f: 120, to: 72, glide: 0.05, a: 0.004, d: 0.09, g: 0.55 * far, into: out });
        v.noise({ src: 'pink', type: 'lowpass', f: 620, a: 0.005, d: 0.06, g: 1.1 * far, into: out });
      });
      at += 0.86 + rnd() * 0.2 + (foot % 6 === 5 ? 0.5 : 0);
      foot++;
    }
    for (let b = B.ladder - 0.5; b < B.chord - 1.4;) {
      const slow = 1.08 + rnd() * 0.16, start = t + b;
      play(start, 0.12, (v) => breath(v, 0, slow, 0.95, true));
      play(start + slow + 0.12, 0.12, (v) => breath(v, 0, slow * 1.15, 1.1, false));
      b += slow * 2.15 + 0.5 + rnd() * 0.2;
    }
    // Open air, and at last the chord the whole score was leaning toward.
    play(t + B.chord - 4, 0.3, (v) => v.noise({ src: 'pink', f: 380, to: 620, glide: 8, q: 0.4, a: 5, h: 4, d: 9, g: 0.09 }));
    play(t + B.chord, 0.7, (v) => pad(v, [5, 12, 21, 24, 31, 33], { a: 1.5, h: 3.5, d: 10, g: 0.21, dark: 520, open: 1500, width: 0.8 }));
    for (const [n, late, g] of [[5, 0, 0.2], [12, 0.05, 0.17], [21, 0.1, 0.19], [24, 0.15, 0.17], [31, 0.21, 0.16], [33, 0.28, 0.2]] as const) {
      play(t + B.chord + 0.25 + late, 0.6, (v) => felt(v, n, g, { long: 2, pan: (n - 20) / 40 }));
    }
  },
}];

export const SCORE: Record<Exclude<TrackId, 'none'>, Part[]> = { title, game, escape, surface, blackout };
