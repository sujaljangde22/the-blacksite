// Sprites for everything that moves: the player, both drones, wall cameras and thrown bolts.
// Every frame is built here, pixel by pixel, from the shared palette. Nothing is loaded from disk.
import type Phaser from 'phaser';
import type { Dir } from '../core/types';
import { PALETTE, type ColorName } from './palette';

// ================================================================ pixel surface

const NAMES = Object.keys(PALETTE) as ColorName[];
const INDEX = Object.fromEntries(NAMES.map((n, i) => [n, i + 1])) as Record<ColorName, number>;

/** One letter per colour, so shapes can be written as text. */
const KEY: Record<string, ColorName> = {
  k: 'ink', K: 'black', c: 'coal', n: 'navy', l: 'slate', t: 'steel', z: 'haze', m: 'mist', f: 'frost',
  q: 'iron0', J: 'iron1', j: 'iron2', i: 'iron3', B: 'bone', W: 'white',
  s: 'skin1', S: 'skin2', h: 'amber0', H: 'skin1',
  D: 'teal0', T: 'teal1', C: 'cyan', G: 'glow',
  a: 'amber1', A: 'amber2', Y: 'amber3', r: 'red1', R: 'red2', P: 'red3',
};

/** A small image of palette indices. 0 is empty. */
export class Px {
  readonly d: Uint8Array;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) { this.w = w; this.h = h; this.d = new Uint8Array(w * h); }
  at(x: number, y: number): number { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  put(x: number, y: number, c: ColorName): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = INDEX[c];
  }
  clear(x: number, y: number): void { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = 0; }
  /** Draws text rows. '.' is skipped. `shift` moves single rows sideways. */
  stamp(rows: readonly string[], x: number, y: number, shift?: (row: number) => number): void {
    rows.forEach((row, r) => {
      const dx = shift ? shift(r) : 0;
      for (let i = 0; i < row.length; i++) {
        const k = KEY[row[i]];
        if (k) this.put(x + i + dx, y + r, k);
      }
    });
  }
  /** Removes single pixels that stick out of a shape. */
  tidy(): void {
    const f = (x: number, y: number) => (this.at(x, y) ? 1 : 0);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (f(x, y) && f(x - 1, y) + f(x + 1, y) + f(x, y - 1) + f(x, y + 1) <= 1) this.clear(x, y);
    }
  }
  /** Repaints lone pixels of some colours that have no neighbour of their own kind. */
  despeckle(kinds: readonly ColorName[], to: ColorName, below: number): void {
    const set = new Set(kinds.map((k) => INDEX[k]));
    for (let y = 0; y < below; y++) for (let x = 0; x < this.w; x++) {
      if (set.has(this.at(x, y)) && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => set.has(this.at(x + a, y + b)))) this.put(x, y, to);
    }
  }
  /** Puts `c` on every empty pixel that touches a filled one. */
  outline(c: ColorName = 'ink'): void {
    const src = this.d.slice();
    const f = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && src[y * this.w + x] !== 0;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!f(x, y) && (f(x - 1, y) || f(x + 1, y) || f(x, y - 1) || f(x, y + 1))) this.put(x, y, c);
    }
  }
  recolor(map: Partial<Record<ColorName, ColorName>>): void {
    const table = new Uint8Array(NAMES.length + 1).map((_, i) => i);
    for (const [from, to] of Object.entries(map)) table[INDEX[from as ColorName]] = INDEX[to as ColorName];
    for (let i = 0; i < this.d.length; i++) this.d[i] = table[this.d[i]];
  }
}

type Pt = readonly [number, number];

/** Lit from the top left: the right and lower edge of a limb takes the shade colour. */
function limb(px: Px, pts: readonly Pt[], ox: number, oy: number, light: ColorName, shade: ColorName, width = 2): void {
  const mask = new Set<number>();
  const id = (x: number, y: number) => (y + 64) * 256 + x + 64;
  const cells: Pt[] = [];
  const add = (x: number, y: number) => { if (!mask.has(id(x, y))) { mask.add(id(x, y)); cells.push([x, y]); } };
  for (let s = 0; s + 1 < pts.length; s++) {
    const [x0, y0] = pts[s], [x1, y1] = pts[s + 1];
    const steep = Math.abs(y1 - y0) >= Math.abs(x1 - x0);
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      for (let w = 0; w < width; w++) add(steep ? x + w : x, steep ? y : y + w);
    }
  }
  for (const [x, y] of cells) {
    const edge = !mask.has(id(x + 1, y)) || (!mask.has(id(x, y + 1)) && mask.has(id(x + 1, y)) && mask.has(id(x - 1, y)));
    px.put(ox + x, oy + y, edge ? shade : light);
  }
}

/** Middle joint of a two-part limb. `side` picks which way it bends. */
function joint(a: Pt, b: Pt, len: number, side: 1 | -1): Pt {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) || 0.001;
  const off = Math.sqrt(Math.max(0, (len * len) / 4 - (d * d) / 4));
  return [(a[0] + b[0]) / 2 + (dy / d) * off * side, (a[1] + b[1]) / 2 - (dx / d) * off * side];
}

// ================================================================ the player

export const PLAYER_W = 32;
export const PLAYER_H = 32;
/** Row of the soles inside a frame. */
export const PLAYER_FEET = 28;
const OX = 16, OY = PLAYER_FEET - 1;

const HEAD: Record<Dir, readonly string[]> = {
  s: [
    '.hhhh.',
    'hHHhhh',
    'hhhhhh',
    'hSShSh',
    'SkSSkS',
    'sSSSSs',
    '.SSSs.',
  ],
  n: [
    '.hhhh.',
    'hHHhhh',
    'hHhhhh',
    'hhhhhh',
    'Shhhhs',
    '.shhs.',
    '.SSSs.',
  ],
  e: [
    '.hhhh.',
    'hHHhhh',
    'hHhhhh',
    'hhhSSS',
    'hhsSkS',
    '.sSSSS',
    '..sSS.',
  ],
  w: [
    '.hhhh.',
    'hHHhhh',
    'hHhhhh',
    'SSShhh',
    'SkSshh',
    'SSSSs.',
    '.SSs..',
  ],
};

/** Jacket and scrubs. The middle row repeats when the body stretches. */
const TORSO: Record<Dir, readonly string[]> = {
  s: [
    'tlssln',
    'llBBln',
    'nlBBin',
    'nBBBin',
    'nBBBic',
    'cBBBic',
    'cBBiic',
  ],
  n: [
    'tnnnnn',
    'tlllln',
    'lzzzzn',
    'nllnln',
    'nllnln',
    'cllnlc',
    'cnnnnc',
  ],
  e: [
    '.tls.',
    'tllB.',
    'tllBB',
    'tllBB',
    'tllBi',
    'tlnBi',
    'nnnBi',
  ],
  w: [
    '.stl.',
    '.Btln',
    'BBtln',
    'BBtln',
    'BBtln',
    'BBlln',
    'BBnnn',
  ],
};

/** ankle x, sole y, pitch: 1 heel up, 0 flat, -1 toe up */
type Foot = readonly [number, number, (-1 | 0 | 1)?];
interface Pose {
  /** Pixels the hips drop. */
  hip?: number;
  /** Pixels the chest lifts away from the hips. */
  rise?: number;
  lean?: number;
  head?: Pt;
  /** Near and far for side views. Screen left and screen right for front and back views. */
  a: Foot; b: Foot;
  /** Hands, measured from their shoulder. */
  ha: Pt; hb: Pt;
  /** How far the jacket tail lifts. */
  flap?: number;
  /** Which hand is drawn behind the body (front and back views). */
  back?: 'a' | 'b';
  blink?: boolean;
}

/** Longer when the chest rises, shorter when it folds. */
const stretch = (rows: readonly string[], rise: number): string[] =>
  [...rows.slice(0, 3), ...Array<string>(Math.max(0, rise)).fill(rows[3]), ...rows.slice(3 + Math.max(0, -rise))];

const pt = (list: readonly Pt[], i: number): Pt => list[i];
const cycle = <T,>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length];

function band(px: Px, x: number, y: number): void {
  px.put(x, y, 'glow'); px.put(x + 1, y, 'iron3');
}

function drawSide(px: Px, west: boolean, p: Pose): void {
  const hip = p.hip ?? 0, rise = p.rise ?? 0, lean = p.lean ?? 0;
  const mx = (x: number) => (west ? -1 - x : x);
  // Limbs are two pixels wide and grow to the right, so mirrored ones start one pixel further left.
  const m2 = (pt: Pt): Pt => (west ? [-2 - pt[0], pt[1]] : pt);
  const hipY = -8 + hip, shY = -13 + hip - rise;

  const leg = (f: Foot, hx: number, light: ColorName, shade: ColorName, skin: ColorName) => {
    const [fx, fy, pitch = 0] = f;
    const ankle: Pt = [fx, fy - 1];
    const h: Pt = [hx, hipY];
    const knee = joint(h, ankle, 7.5, 1);
    limb(px, [m2(h), m2(knee), m2([ankle[0], ankle[1] - (pitch === 1 ? 1 : 0)])], OX, OY, light, shade);
    const cells: Pt[] = pitch === 1 ? [[fx, fy - 1], [fx + 1, fy - 1], [fx + 1, fy]]
      : pitch === -1 ? [[fx, fy], [fx + 1, fy], [fx + 2, fy - 1]]
        : [[fx, fy], [fx + 1, fy], [fx + 2, fy]];
    for (const [x, y] of cells) px.put(OX + mx(x), OY + y, skin);
  };
  const arm = (hand: Pt, sx: number, light: ColorName, shade: ColorName, skin: ColorName, left: boolean) => {
    const s: Pt = [sx, shY];
    const h: Pt = [sx + hand[0], shY + hand[1]];
    const elbow = joint(s, h, 7.6, -1);
    limb(px, [m2(s), m2(elbow), m2(h)], OX, OY, light, shade);
    const [hx, hy] = m2(h).map(Math.round);
    const down = hand[1] > Math.abs(hand[0]) * 0.8;
    const dir = west ? -1 : 1;
    if (down) {
      px.put(OX + hx, OY + hy + 1, skin); px.put(OX + hx + 1, OY + hy + 1, skin);
      if (left) band(px, OX + hx, OY + hy);
    } else {
      const fwd = Math.sign(hand[0]) * dir;
      const flat = Math.abs(h[0] - elbow[0]) > Math.abs(h[1] - elbow[1]);
      const tip = fwd > 0 ? hx + (flat ? 1 : 2) : hx - 1;
      px.put(OX + tip, OY + hy, skin); px.put(OX + tip, OY + hy + 1, skin);
      if (left) { px.put(OX + tip - fwd, OY + hy, 'glow'); px.put(OX + tip - fwd, OY + hy + 1, 'iron3'); }
    }
  };

  const chestX = (row: number, n: number) => mx(0) * 0 + Math.round((lean * (n - 1 - row)) / (n - 1)) * (west ? -1 : 1);
  const leanX = lean;
  arm(p.hb, leanX, 'navy', 'navy', 'skin1', !west);
  leg(p.b, -1, 'iron3', 'iron2', 'skin1');
  leg(p.a, -1, 'bone', 'iron3', 'skin2');

  const rows = TORSO[west ? 'w' : 'e'];
  const body = stretch(rows, rise);
  px.stamp(body, OX - (west ? 2 : 3), OY + shY - 1, (r) => chestX(r, body.length));
  const flap = p.flap ?? 0;
  for (let i = 1; i <= flap; i++) {
    const x = west ? 2 + i : -3 - i;
    px.put(OX + x, OY + hipY + 1 - i, i === flap ? 'steel' : 'slate');
    px.put(OX + x, OY + hipY + 2 - i, 'navy');
  }
  const [hdx, hdy] = p.head ?? [0, 0];
  const head = HEAD[west ? 'w' : 'e'].map((r) => (p.blink ? r.replace('k', 's') : r));
  px.stamp(head, OX + (west ? -4 - leanX - hdx : -2 + leanX + hdx), OY + shY - 8 + hdy);
  arm(p.ha, leanX - 1, 'steel', 'slate', 'skin2', west);
}

function drawFront(px: Px, north: boolean, p: Pose): void {
  const hip = p.hip ?? 0, rise = p.rise ?? 0, sway = p.lean ?? 0;
  const hipY = -8 + hip, shY = -13 + hip - rise;
  const leg = (f: Foot, left: boolean) => {
    const [dx, dy, pitch = 0] = f;
    const x0 = left ? -3 : 1;
    const far = north ? dy > 0 : dy < -1;
    const light: ColorName = far ? 'iron3' : 'bone', shade: ColorName = far ? 'iron2' : 'iron3';
    const bent = hip >= 2;
    for (let y = hipY; y <= dy - 2; y++) {
      const t = (y - hipY) / Math.max(1, dy - 2 - hipY);
      let x = x0 + Math.round(dx * t);
      if (bent && t > 0.25 && t < 0.8) x += left ? -1 : 1;
      px.put(OX + x, OY + y, light); px.put(OX + x + 1, OY + y, shade);
      if (t < 0.45) px.put(OX + (left ? x + 2 : x - 1), OY + y, left ? 'iron2' : 'bone');
    }
    const fx = OX + x0 + dx, fy = OY + dy;
    if (pitch === 1) { px.put(fx, fy - 1, 'skin1'); px.put(fx + 1, fy - 1, 'skin1'); } else {
      px.put(fx, fy - 1, north ? 'skin1' : 'skin2'); px.put(fx + 1, fy - 1, 'skin1');
      px.put(fx, fy, 'skin2'); px.put(fx + 1, fy, north ? 'skin1' : 'skin2');
    }
  };
  const arm = (hand: Pt, left: boolean, behind: boolean) => {
    const sx = (left ? -5 : 3) + sway;
    const s: Pt = [sx, shY], h: Pt = [sx + hand[0], shY + hand[1]];
    const elbow = joint(s, h, 6, left ? 1 : -1);
    limb(px, [s, elbow, h], OX, OY, behind ? 'navy' : left ? 'steel' : 'slate', behind ? 'navy' : left ? 'slate' : 'navy');
    const hx = Math.round(h[0]), hy = Math.round(h[1]) + (hand[1] >= 0 ? 1 : -1);
    px.put(OX + hx, OY + hy, behind ? 'skin1' : 'skin2'); px.put(OX + hx + 1, OY + hy, behind ? 'skin1' : left ? 'skin2' : 'skin1');
    // The band is on the left wrist: screen right from the front, screen left from behind.
    if (left === north) band(px, OX + hx, OY + Math.round(h[1]));
  };
  // The leg reaching away from the viewer goes first.
  const aBack = p.a[1] < p.b[1];
  if (p.back === 'a' || north) arm(p.ha, true, p.back === 'a');
  if (p.back === 'b' || north) arm(p.hb, false, p.back === 'b');
  leg(aBack ? p.a : p.b, aBack); leg(aBack ? p.b : p.a, !aBack);
  const rows = TORSO[north ? 'n' : 's'];
  const body = stretch(rows, rise);
  px.stamp(body, OX - 3, OY + shY - 1, (r) => (r < body.length / 2 ? sway : 0));
  const flap = p.flap ?? 0;
  if (flap) {
    for (const [x, c] of [[-4, 'slate'], [3, 'navy']] as const) {
      px.put(OX + x, OY + hipY + 1, c);
      if (flap > 1) px.put(OX + x, OY + hipY, c);
    }
  }
  if (!north) {
    if (p.back !== 'a') arm(p.ha, true, false);
    if (p.back !== 'b') arm(p.hb, false, false);
  }
  const [hdx, hdy] = p.head ?? [0, 0];
  const head = HEAD[north ? 'n' : 's'].map((r) => (p.blink ? r.replaceAll('k', 's') : r));
  px.stamp(head, OX - 3 + sway + hdx, OY + shY - 8 + hdy);
}

export type PlayerAnim = 'idle' | 'sneak' | 'walk' | 'run' | 'use' | 'throw' | 'hide' | 'caught' | 'crawl';
export const PLAYER_ANIMS: Record<PlayerAnim, number> = {
  idle: 4, sneak: 6, walk: 8, run: 8, use: 4, throw: 5, hide: 4, caught: 5, crawl: 4,
};
export const DIRS: readonly Dir[] = ['s', 'e', 'n', 'w'];

// ---- side view poses, facing right

const WALK_FOOT: readonly Foot[] = [[4, 0, -1], [1, 0, 0], [-2, 0, 0], [-4, 0, 1], [-6, 0, 1], [-5, -2, 1], [-1, -2, 1], [3, -1, -1]];
const WALK_ARM: readonly Pt[] = [[-4, 5], [-3, 6], [0, 6], [3, 6], [4, 5], [3, 6], [1, 6], [-2, 6]];
const RUN_FOOT: readonly Foot[] = [[4, 0, -1], [0, 0, 0], [-4, 0, 1], [-7, -2, 1], [-7, -4, 1], [-3, -5, 1], [2, -4, 0], [5, -2, -1]];
const RUN_ARM: readonly Pt[] = [[-5, 3], [-4, 4], [0, 5], [4, 3], [5, 1], [4, 3], [1, 5], [-3, 4]];
const SNEAK_FOOT: readonly Foot[] = [[3, 0, -1], [0, 0, 0], [-3, 0, 0], [-5, 0, 1], [-4, -2, 1], [1, -2, 0]];

const SIDE: Record<Exclude<PlayerAnim, 'crawl'>, (i: number) => Pose> = {
  idle: (i) => ({
    a: [0, 0], b: [-2, 0], rise: [0, 1, 1, 0][i], ha: pt([[0, 6], [0, 6], [0, 7], [0, 6]], i), hb: [1, 6],
  }),
  walk: (i) => ({
    a: cycle(WALK_FOOT, i), b: cycle(WALK_FOOT, i + 4), hip: [1, 1, 0, 0][i % 4], lean: 1,
    ha: cycle(WALK_ARM, i), hb: cycle(WALK_ARM, i + 4), flap: [0, 1, 1, 0][i % 4],
  }),
  run: (i) => ({
    a: cycle(RUN_FOOT, i), b: cycle(RUN_FOOT, i + 4), hip: [1, 2, 0, 0][i % 4], lean: 3,
    ha: cycle(RUN_ARM, i), hb: cycle(RUN_ARM, i + 4), flap: [2, 1, 2, 3][i % 4],
  }),
  sneak: (i) => ({
    a: cycle(SNEAK_FOOT, i), b: cycle(SNEAK_FOOT, i + 3), hip: [3, 3, 2][i % 3], lean: 3, head: [1, 1],
    ha: pt([[2, 5], [3, 4], [4, 4], [4, 4], [3, 4], [2, 5]], i), hb: pt([[4, 4], [3, 4], [3, 4], [2, 4], [3, 4], [4, 4]], i),
  }),
  use: (i) => ({
    a: [1, 0], b: [-3, 0], lean: [0, 1, 1, 1][i], ha: pt([[3, 4], [6, 1], [7, 0], [6, 1]], i), hb: [1, 6],
  }),
  throw: (i) => ({
    a: ([[-2, 0], [-3, 0], [-4, 0, 1], [-5, 0, 1], [-2, 0]] as Foot[])[i], b: ([[1, 0], [2, 0, -1], [3, 0], [3, 0], [1, 0]] as Foot[])[i],
    hip: [0, 0, 1, 1, 0][i], lean: [0, -1, 2, 3, 1][i],
    ha: pt([[-3, 4], [-5, -3], [6, -5], [6, 3], [3, 5]], i), hb: pt([[2, 5], [5, 0], [1, 5], [-3, 5], [0, 6]], i), flap: [0, 0, 1, 2, 0][i],
  }),
  hide: (i) => ({
    a: ([[1, 0], [2, 0], [1, 0], [0, 0]] as Foot[])[i], b: ([[-3, 0, 1], [-2, 0], [-1, 0], [-1, 0]] as Foot[])[i], hip: [1, 2, 3, 3][i], lean: [1, 2, 2, 1][i], head: [0, i > 1 ? 1 : 0],
    ha: pt([[2, 5], [3, 3], [3, 2], [2, 2]], i), hb: pt([[3, 5], [3, 3], [2, 3], [2, 3]], i),
  }),
  caught: (i) => ({
    a: ([[1, 0], [1, 0], [2, 0], [-2, 0, 1], [-2, 0, 1]] as Foot[])[i], b: ([[-3, 0], [-4, 0], [-3, 0, 1], [-5, 0, 1], [-5, 0, 1]] as Foot[])[i],
    hip: [0, 0, 2, 4, 4][i], lean: [-1, -2, -1, 0, 2][i], head: pt([[-1, 0], [-1, 0], [0, 0], [0, 0], [1, 2]], i),
    ha: pt([[3, 3], [6, -5], [6, -3], [4, 1], [2, 5]], i), hb: pt([[4, 2], [7, -3], [6, -1], [4, 2], [3, 5]], i),
  }),
};

// ---- front and back poses. a is screen left, b is screen right.

const FRONT_STEP: readonly Foot[] = [[0, 1], [0, 0], [0, 0], [0, -1], [0, -2, 1], [0, -3, 1], [0, -2], [0, 0]];
const BACK_STEP: readonly Foot[] = [[0, -1], [0, 0], [0, 0], [0, 1], [0, 1, 1], [0, -1, 1], [0, -2, 1], [0, -2]];
const FRONT_RUN: readonly Foot[] = [[1, 1], [0, 0], [0, -1, 1], [0, -3, 1], [0, -5, 1], [0, -4, 1], [0, -2], [0, 0]];
const BACK_RUN: readonly Foot[] = [[1, -1], [0, 0], [0, 1, 1], [0, -1, 1], [0, -3, 1], [0, -4, 1], [0, -4, 1], [0, -3]];

const FRONT: Record<Exclude<PlayerAnim, 'crawl'>, (i: number, north: boolean) => Pose> = {
  // a breath in, a small shift of weight, and out again
  idle: (i) => ({ a: [0, 0], b: [0, 0], rise: [0, 1, 1, 0][i], lean: [0, 0, 1, 1][i], ha: [0, 6], hb: [0, 6] }),
  walk: (i, n) => {
    const s = n ? BACK_STEP : FRONT_STEP;
    const fwd = [0, 0, 1, 1, 2, 2, 1, 1]; // arm phase for screen left: 2 = swung to the front
    const A = (k: number): Pt => { const v = cycle(fwd, k); return v === 2 ? [1, n ? 4 : 6] : v === 1 ? [0, 6] : [0, n ? 6 : 4]; };
    return { a: cycle(s, i), b: cycle(s, i + 4), hip: [1, 1, 0, 0][i % 4], ha: A(i), hb: (([x, y]) => [-x, y] as Pt)(A(i + 4)) };
  },
  run: (i, n) => {
    const s = n ? BACK_RUN : FRONT_RUN;
    const mir = ([x, y, k]: Foot): Foot => [-x, y, k];
    const P: Pt[] = n ? [[-1, 5], [-1, 4], [0, 4], [1, 3], [1, 2], [1, 3], [0, 4], [-1, 5]] : [[-1, 3], [-1, 3], [0, 4], [1, 5], [2, 4], [2, 4], [1, 5], [0, 4]];
    return {
      a: cycle(s, i), b: mir(cycle(s, i + 4)), hip: [1, 1, 0, -1][i % 4], head: [0, 1],
      ha: cycle(P, i), hb: (([x, y]) => [-x, y] as Pt)(cycle(P, i + 4)), flap: [1, 2, 2, 1][i % 4],
    };
  },
  sneak: (i, n) => {
    const s: readonly Foot[] = n
      ? [[0, -1], [0, 0], [0, 0], [0, 1, 1], [0, -1, 1], [0, -2]]
      : [[0, 1], [0, 0], [0, 0], [0, -1, 1], [0, -2, 1], [0, -1]];
    const mir = ([x, y, k]: Foot): Foot => [-x, y, k];
    return { a: cycle(s, i), b: mir(cycle(s, i + 3)), hip: [3, 3, 2][i % 3], rise: -1, head: [0, 1], ha: [2, n ? 3 : 4], hb: [-2, n ? 3 : 4] };
  },
  use: (i, n) => ({
    a: [0, n ? 0 : 1], b: [0, n ? -1 : 0], head: [0, n ? 0 : 1],
    // The right hand does the work: screen right from behind, screen left from the front.
    ha: n ? [0, 6] : pt([[1, 5], [2, 6], [3, 7], [2, 7]], i), hb: n ? pt([[1, 3], [2, -5], [2, -6], [2, -5]], i) : [0, 6],
  }),
  throw: (i, n) => {
    const step = ([[0, 0], [0, n ? -1 : 1], [0, n ? -1 : 1], [0, n ? -1 : 1], [0, 0]] as Foot[])[i];
    const stay = ([[0, 0], [0, 0], [0, n ? 1 : -1], [0, n ? 1 : -2], [0, 0]] as Foot[])[i];
    const rest = ([[0, 5], [-2, 3], [0, 5], [0, 6], [0, 6]] as Pt[])[i];
    const arm = ([[2, 4], [3, -4], [n ? 1 : 0, -6], n ? [2, -5] : [-3, 4], [-1, 5]] as Pt[])[i];
    const flip = ([x, y]: Pt): Pt => [-x, y];
    return n ? { a: stay, b: step, hip: [0, 0, 1, 1, 0][i], ha: rest, hb: arm } : { a: step, b: stay, hip: [0, 0, 1, 1, 0][i], ha: flip(arm), hb: flip(rest) };
  },
  hide: (i) => ({ a: [0, 0], b: [0, 0], hip: [1, 2, 3, 3][i], head: [0, [0, 1, 1, 2][i]], ha: pt([[1, 5], [2, 4], [2, 3], [2, 3]], i), hb: pt([[-1, 5], [-2, 4], [-2, 3], [-2, 3]], i) }),
  caught: (i) => ({
    a: ([[0, 0], [-1, 0], [-1, 0], [-1, 0], [-1, 0]] as Foot[])[i], b: ([[0, 0], [1, 0], [1, 0], [1, 0], [1, 0]] as Foot[])[i],
    hip: [0, 0, 2, 4, 4][i], head: pt([[0, -1], [0, 0], [0, 0], [0, 0], [0, 2]], i),
    ha: pt([[-2, 3], [-3, -5], [-3, -4], [-2, 1], [0, 5]], i), hb: pt([[2, 3], [3, -5], [3, -4], [2, 1], [0, 5]], i),
  }),
};

function drawCrawl(px: Px, dir: Dir, i: number): void {
  const step = [0, 1, 0, -1][i], up = i % 2;
  if (dir === 'e' || dir === 'w') {
    const west = dir === 'w';
    const m2 = ([x, y]: Pt): Pt => (west ? [-2 - x, y] : [x, y]);
    const m1 = (x: number) => (west ? -1 - x : x);
    // far limbs
    limb(px, [m2([4, -6]), m2([5 - step * 2, -1])], OX, OY, 'navy', 'navy');
    px.put(OX + m1(6 - step * 2), OY, 'skin1'); px.put(OX + m1(7 - step * 2), OY, 'skin1');
    limb(px, [m2([-4, -5]), m2([-3 + step * 2, -1]), m2([-8 + step * 2, -1])], OX, OY, 'iron3', 'iron2');
    // near leg: thigh down to the knee, shin along the ground
    limb(px, [m2([-4, -6]), m2([-3 - step * 2, -1]), m2([-8 - step * 2, -1])], OX, OY, 'bone', 'iron3');
    const heel = OX + m1(-9 - step * 2) - (west ? 1 : 0);
    px.put(heel, OY, 'skin2'); px.put(heel, OY - 1, 'skin2');
    // back
    const back = west ? ['..ttttll.', '.ttlllllnn', 'BtllllllBB', 'BBnnnnnBBi'] : ['.lttttt..', 'ttlllllll.', 'BBlllllltB', 'iBBnnnnnBB'];
    px.stamp(back, OX - 5, OY - 9 - up);
    px.stamp(HEAD[dir], OX + (west ? -11 : 4), OY - 13 - up);
    limb(px, [m2([3, -6 - up]), m2([4 + step * 2, -1])], OX, OY, 'steel', 'slate');
    px.put(OX + m1(5 + step * 2), OY, 'skin2'); px.put(OX + m1(6 + step * 2), OY, 'skin2');
    if (west) { px.put(OX + m1(5 + step * 2), OY - 1, 'glow'); }
  } else {
    const n = dir === 'n';
    const hA = n ? -10 - step : -step, hB = n ? -10 + step : step;
    const back = ['.tllln.', 'ttlllln', 'tllnlln', 'tllnlln', 'tllnlln', '.lnnnn.'];
    if (n) {
      px.stamp(['ss', 'BB', 'Bi', 'Bi'].reverse(), OX - 3, OY - 3 + (step > 0 ? 0 : -1));
      px.stamp(['ss', 'BB', 'Bi', 'Bi'].reverse(), OX + 1, OY - 3 + (step < 0 ? 0 : -1));
      for (const [x, y] of [[-5, hA], [3, hB]] as const) { px.stamp(['SS', 'tl', 'tl', 'tl'], OX + x, OY + y); if (x < 0) px.put(OX + x, OY + y + 1, 'glow'); }
      px.stamp(back.map((r) => r.slice(0, 6)), OX - 3, OY - 9 - up);
      px.stamp(HEAD.n, OX - 3, OY - 14 - up);
    } else {
      px.stamp(back.map((r) => r.slice(0, 6)), OX - 3, OY - 11 - up);
      for (const [x, y] of [[-5, hA], [3, hB]] as const) { px.stamp(['tl', 'tl', 'tl', 'll', 'SS'], OX + x, OY - 5 + y); if (x > 0) px.put(OX + x, OY - 2 + y, 'glow'); }
      px.stamp(HEAD.s, OX - 3, OY - 9 - up);
    }
  }
}

const DARKER: Partial<Record<ColorName, ColorName>> = {
  bone: 'haze', iron3: 'steel', iron2: 'slate', steel: 'navy', slate: 'navy', navy: 'coal', skin2: 'skin1', skin1: 'amber0', glow: 'teal1',
};

/**
 * The player out of the light. Darkness takes a tone or two off everything, which would swallow a dark jacket
 * and dark hair whole, so those start one tone up. Skin keeps its own colour.
 */
export const DARK_ADAPTED: Partial<Record<ColorName, ColorName>> = {
  bone: 'frost', iron3: 'mist', iron2: 'haze', steel: 'haze', slate: 'steel', navy: 'slate', coal: 'navy', amber0: 'iron2',
};

export function playerFrame(anim: PlayerAnim, dir: Dir, i: number, blink = false): Px {
  const px = new Px(PLAYER_W, PLAYER_H);
  if (anim === 'crawl') drawCrawl(px, dir, i);
  else if (dir === 'e' || dir === 'w') drawSide(px, dir === 'w', { ...SIDE[anim](i), blink });
  else drawFront(px, dir === 'n', { ...FRONT[anim](i, dir === 'n'), blink });
  px.despeckle(['bone', 'iron3'], 'slate', OY - 5);
  if (anim === 'hide' && i === 3) px.recolor(DARKER);
  px.outline();
  return px;
}

// ================================================================ solids seen from above at an angle

// Drones and cameras turn smoothly, so they are modelled as small solids and each frame is traced
// pixel by pixel, then painted with flat palette tones. Local axes: x forward, y right, z up.

/** Screen height of one unit of ground depth, and of one unit of height. */
const KY = 0.64, KZ = 0.77;
type Solid = (x: number, y: number, z: number) => number;
/** A traced pixel: local position and normal, light, and how far it sits towards the viewer. */
interface Hit { x: number; y: number; z: number; near: number; nx: number; ny: number; nz: number; light: number }
interface Attitude { yaw: number; roll?: number; pitch?: number }

/** Rows of the local-to-world rotation. */
function basis({ yaw, roll = 0, pitch = 0 }: Attitude): number[] {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // roll about x, then pitch about y (nose down is positive), then yaw about z
  return [
    cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr,
    sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr,
    -sp, cp * sr, cp * cr,
  ];
}

/** Where a local point lands on screen, relative to the centre of the frame. */
function project(m: readonly number[], x: number, y: number, z: number): Pt {
  const wx = m[0] * x + m[1] * y + m[2] * z, wy = m[3] * x + m[4] * y + m[5] * z, wz = m[6] * x + m[7] * y + m[8] * z;
  return [wx, wy * KY - wz * KZ];
}

function trace(w: number, h: number, cx: number, cy: number, solid: Solid, m: readonly number[], reach: number, ky = KY, kz = KZ): (Hit | null)[] {
  const out: (Hit | null)[] = new Array<Hit | null>(w * h).fill(null);
  const L = [-0.52, 0.28, 0.81];
  const local = (sx: number, sy: number, z: number): [number, number, number] => {
    const wy = (sy + z * kz) / ky;
    return [m[0] * sx + m[3] * wy + m[6] * z, m[1] * sx + m[4] * wy + m[7] * z, m[2] * sx + m[5] * wy + m[8] * z];
  };
  const STEP = 0.5;
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const sx = px + 0.5 - cx, sy = py + 0.5 - cy;
    for (let z = reach; z >= -reach; z -= STEP) {
      let p = local(sx, sy, z);
      if (solid(p[0], p[1], p[2]) > 0) continue;
      let a = z, b = z + STEP;
      for (let k = 0; k < 5; k++) {
        const c = (a + b) / 2;
        p = local(sx, sy, c);
        if (solid(p[0], p[1], p[2]) > 0) b = c; else a = c;
      }
      p = local(sx, sy, a);
      const [x, y, zz] = p, e = 0.12;
      let nx = solid(x + e, y, zz) - solid(x - e, y, zz), ny = solid(x, y + e, zz) - solid(x, y - e, zz), nz = solid(x, y, zz + e) - solid(x, y, zz - e);
      const n = Math.hypot(nx, ny, nz) || 1;
      nx /= n; ny /= n; nz /= n;
      const wx = m[0] * nx + m[1] * ny + m[2] * nz, wy = m[3] * nx + m[4] * ny + m[5] * nz, wz = m[6] * nx + m[7] * ny + m[8] * nz;
      out[py * w + px] = { x, y, z: zz, near: m[3] * x + m[4] * y + m[5] * zz, nx, ny, nz, light: wx * L[0] + wy * L[1] + wz * L[2] };
      break;
    }
  }
  return out;
}

const ramp = (v: number, steps: readonly (readonly [number, ColorName])[], last: ColorName): ColorName => {
  for (const [at, c] of steps) if (v > at) return c;
  return last;
};
const ellipsoid = (x: number, y: number, z: number, a: number, b: number, c: number): number =>
  Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2) - 1;
/** Box with rounded edges. */
const box = (x: number, y: number, z: number, a: number, b: number, c: number, r: number): number => {
  const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};

// ================================================================ drones

export const FACINGS = 16;
export const DRONE_W = 32;
export const DRONE_H = 30;
/** Centre of the hull inside a frame. */
export const DRONE_CX = 16, DRONE_CY = 15;

/** shut and dim belong to waking and landing. round is calm, slit is suspicion, hard is pursuit. */
export type Eye = 'shut' | 'dim' | 'round' | 'slit' | 'slitL' | 'slitR' | 'hard' | 'hard2';
export const EYES: readonly Eye[] = ['shut', 'dim', 'round', 'slit', 'slitL', 'slitR', 'hard', 'hard2'];
/** Hard bank left, bank left, level, bank right, hard bank right, leaning into a chase, landed and tilted. */
export type Lean = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const LEANS: readonly { roll: number; pitch: number }[] = [
  { roll: -0.3, pitch: 0.04 }, { roll: -0.15, pitch: 0.02 }, { roll: 0, pitch: 0 }, { roll: 0.15, pitch: 0.02 }, { roll: 0.3, pitch: 0.04 },
  { roll: 0, pitch: 0.1 }, { roll: 0.2, pitch: 0.02 },
];
const yawOf = (facing: number): number => (facing / FACINGS) * Math.PI * 2;

// ---- Orderly: a porcelain ward appliance with one eye

const orderlyHull: Solid = (x, y, z) => ellipsoid(x, y, z, 9.5, 9, z > 0 ? 6.6 : 2.8);
const orderlyPod: Solid = (x, y, z) => ellipsoid(x + 0.5, Math.abs(y) - 9.2, z + 0.4, 3, 1.7, 2.4);
/** Dark collar under the shell, where the arms fold away. */
const orderlyCollar: Solid = (x, y, z) => Math.max(ellipsoid(x, y, z, 7.2, 7.2, 40), Math.abs(z + 3) - 1.7);
const orderlySolid: Solid = (x, y, z) => Math.min(orderlyHull(x, y, z), orderlyPod(x, y, z), orderlyCollar(x, y, z));

/** Where the eye sits on the hull: straight ahead and a little up. */
const EYE_UP = 0.52;
/** Flattens the curved hull around the eye so its shape stays clean. Returns null on the far side. */
function eyePlane(p: Hit): Pt | null {
  const dx = p.x / 9.5, dy = p.y / 9, dz = p.z / (p.z > 0 ? 6.6 : 2.8), n = Math.hypot(dx, dy, dz) || 1;
  const c = Math.cos(EYE_UP), q = Math.sin(EYE_UP);
  if ((dx * c + dz * q) / n < 0.5) return null;
  return [(dy / n) * 9.2, ((dz * c - dx * q) / n) * 7.4];
}

/** Eye pixel for a point on the lens. u across, v up, in pixels. null leaves the hull showing. */
function lens(eye: Eye, u: number, v: number): ColorName | null {
  const r = Math.hypot(u, v);
  const shift = eye === 'slitL' ? -1.6 : eye === 'slitR' ? 1.6 : 0;
  switch (eye) {
    case 'shut': return r > 4.1 ? null : Math.abs(v + 1.5 - u * u * 0.12) < 0.6 ? 'iron0' : r > 3.3 && v > -1 ? 'iron2' : 'iron3';
    case 'dim': return r > 4 ? null : Math.abs(v) < 0.8 && Math.abs(u) < 3 ? (Math.abs(u) < 1.2 ? 'cyan' : 'teal1') : Math.abs(v) < 1.6 ? 'ink' : 'iron3';
    case 'round': return r > 4.1 ? null : r > 3.1 ? 'ink' : r > 2.4 ? 'teal1' : r > 1.2 ? 'cyan' : 'glow';
    case 'slit': case 'slitL': case 'slitR':
      return r > 4.3 ? null : Math.abs(v) < 0.95 && Math.abs(u) < 3.7 ? (Math.abs(u - shift) < 1.3 ? 'amber3' : 'amber2') : Math.abs(v) < 1.9 ? 'ink' : v > 0 ? 'iron3' : 'iron2';
    case 'hard': case 'hard2': {
      const s = Math.max(Math.abs(u), Math.abs(v));
      return r > 4.9 ? null : r > 4.1 ? 'ink' : r > 2.9 ? (eye === 'hard' ? 'red3' : 'red2') : s < 1.1 ? 'white' : 'ink';
    }
  }
}

function paintOrderly(p: Hit): ColorName {
  if (orderlyHull(p.x, p.y, p.z) > 0.02) {
    if (orderlyPod(p.x, p.y, p.z) < 0.05) return ramp(p.light, [[0.8, 'haze'], [0.35, 'steel']], 'slate');
    return p.z > -2.2 ? 'iron0' : p.light > 0.2 ? 'iron2' : 'iron1';
  }
  if (p.z < 0) return ramp(p.light, [[0.3, 'iron3']], 'iron2');
  // the lid: a fine ring on top, and vents behind it
  const ring = Math.hypot(p.x + 1, p.y);
  if (p.near > -1 && ring > 3.8 && ring < 4.7) return 'iron3';
  if (p.x < -5 && p.z > 0.6 && p.z < 3.8 && Math.abs(p.y) < 3.2) return Math.floor(Math.abs(p.y) + 0.5) % 2 ? 'iron3' : 'iron1';
  return ramp(p.light, [[0.975, 'white'], [0.5, 'bone'], [0, 'iron3']], 'iron2');
}

// ---- Porter: a low battery carrier with an empty stretcher pad

const porterBody: Solid = (x, y, z) => box(x, y, z, 10.4, 7.2, 4.1, 1.1);
/** Four lift pads at the corners. */
const porterPad: Solid = (x, y, z) => ellipsoid(Math.abs(x) - 6.4, Math.abs(y) - 7.2, z + 2.9, 3.4, 1.6, 1.6);
const porterSolid: Solid = (x, y, z) => Math.min(
  porterBody(x, y, z),
  box(x + 0.5, y, z - 4.3, 7.3, 4.8, 1, 0.6),
  box(x - 10.4, y, z - 0.6, 2.1, 3.1, 3.3, 0.8),
  porterPad(x, y, z),
);

function porterLamp(eye: Eye, u: number, v: number): ColorName {
  const shift = eye === 'slitL' ? -1.2 : eye === 'slitR' ? 1.2 : 0;
  switch (eye) {
    case 'shut': return 'iron0';
    case 'dim': return Math.abs(v) < 0.8 ? 'teal1' : 'ink';
    case 'round': return Math.hypot(u, v) < 1.2 ? 'glow' : Math.hypot(u, v) < 2.4 ? 'cyan' : 'ink';
    case 'slit': case 'slitL': case 'slitR': return Math.abs(v) < 1.05 ? (Math.abs(u - shift) < 1 ? 'amber3' : 'amber2') : 'iron0';
    case 'hard': case 'hard2': return Math.max(Math.abs(u), Math.abs(v)) < 0.95 ? 'white' : Math.abs(u) < 1.9 && Math.abs(v) < 1.4 ? 'ink' : eye === 'hard' ? 'red3' : 'red2';
  }
}

function paintPorter(p: Hit, eye: Eye): ColorName {
  if (p.x > 11.4 && p.nz < 0.8) return porterLamp(eye, Math.abs(p.ny) > 0.5 ? 1.5 : p.y, (p.z - 0.6) * 0.8);
  if (p.x > 9 && Math.abs(p.y) < 3.3 && p.z > -3 && porterBody(p.x, p.y, p.z) > 0.05) return p.light > 0.4 ? 'iron3' : 'iron1';
  if (porterPad(p.x, p.y, p.z) < 0.03 && Math.abs(p.y) > 6.8) return p.nz > 0.8 && p.light > 0.6 ? 'iron2' : p.light > 0.3 ? 'iron1' : 'iron0';
  if (p.z > 4.15 && Math.abs(p.x + 0.5) < 7.4 && Math.abs(p.y) < 5) {
    // the pad and its straps
    if (Math.abs(p.x - 3) < 0.6 || Math.abs(p.x + 4) < 0.6) return Math.abs(p.y) < 0.8 ? 'iron3' : 'black';
    return p.nz > 0.8 ? 'slate' : p.light > 0.4 ? 'steel' : 'navy';
  }
  if (p.x > 9 && p.nx > 0.55 && p.z < 3.4) return Math.floor((p.z + 4.1) / 1.3) % 2 ? 'iron2' : 'ink';
  if (p.nx < -0.6 && Math.abs(p.y) < 4 && p.z < 1.6 && p.z > -1.6) return 'ink';
  if (p.nz > 0.85) return 'iron1';
  if (p.nz > 0.3) return p.light > 0.5 ? 'iron3' : 'iron2';
  if (Math.abs(p.z + 0.2) < 0.6) return 'black';
  return p.light > 0.2 ? 'iron1' : 'iron0';
}

const traces = new Map<string, (Hit | null)[]>();
function hull(type: 'orderly' | 'porter', facing: number, lean: Lean): (Hit | null)[] {
  const id = `${type}${facing}/${lean}`;
  let hit = traces.get(id);
  if (!hit) {
    const k = type === 'porter' ? 0.7 : 1;
    const m = basis({ yaw: yawOf(facing), roll: LEANS[lean].roll * k, pitch: LEANS[lean].pitch * k });
    hit = trace(DRONE_W, DRONE_H, DRONE_CX, DRONE_CY, type === 'orderly' ? orderlySolid : porterSolid, m, 9);
    traces.set(id, hit);
  }
  return hit;
}

export function droneFrame(type: 'orderly' | 'porter', facing: number, lean: Lean, eye: Eye): Px {
  const px = new Px(DRONE_W, DRONE_H);
  hull(type, facing, lean).forEach((p, i) => {
    if (!p) return;
    let c = type === 'orderly' ? paintOrderly(p) : paintPorter(p, eye);
    const at = type === 'orderly' && (facing < 10 || facing > 14) && orderlyHull(p.x, p.y, p.z) < 0.05 ? eyePlane(p) : null;
    if (at) c = lens(eye, at[0], at[1]) ?? c;
    px.d[i] = INDEX[c];
  });
  px.tidy();
  px.outline();
  return px;
}

// ---- Orderly arms. Drawn under the hull, folded like clasped hands until a chase.

export const ARM_W = 48, ARM_H = 44, ARM_CX = 24, ARM_CY = 20;
/** 0 clasped, 1 loosened, 2 opening, 3 reaching, 4 reaching with open fingers. */
export const ARM_STAGES = 5;
const ARM_POSE: readonly { elbow: readonly number[]; hand: readonly number[]; spread: number }[] = [
  { elbow: [7, 5.4, -6.4], hand: [6.4, 1.1, -8], spread: 0 },
  { elbow: [8, 6.6, -6.6], hand: [8.6, 2.6, -8], spread: 0.6 },
  { elbow: [9, 8.6, -6], hand: [12.4, 5, -6.6], spread: 1.2 },
  { elbow: [10.4, 9, -5], hand: [16.4, 5.6, -4], spread: 1.2 },
  { elbow: [10.8, 9.4, -5], hand: [17, 6.4, -3.6], spread: 2.3 },
];

function line(px: Px, a: Pt, b: Pt, c: ColorName): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
  for (let i = 0; i <= n; i++) px.put(Math.floor(a[0] + ((b[0] - a[0]) * i) / n), Math.floor(a[1] + ((b[1] - a[1]) * i) / n), c);
}

export function armFrame(facing: number, stage: number): Px {
  const px = new Px(ARM_W, ARM_H), m = basis({ yaw: yawOf(facing) }), pose = ARM_POSE[stage];
  const at = (x: number, y: number, z: number): Pt => { const [sx, sy] = project(m, x, y, z); return [ARM_CX + sx, ARM_CY + sy]; };
  for (const side of [-1, 1]) {
    const shoulder = at(3, 4 * side, -4), [ex, ey, ez] = pose.elbow, [hx, hy, hz] = pose.hand;
    const elbow = at(ex, ey * side, ez), hand = at(hx, hy * side, hz);
    line(px, shoulder, elbow, 'iron2');
    line(px, elbow, hand, 'iron3');
    px.put(Math.floor(elbow[0]), Math.floor(elbow[1]), 'bone');
    if (pose.spread === 0) px.put(Math.floor(hand[0]), Math.floor(hand[1]), 'bone');
    else for (const f of [-1, 1]) line(px, hand, at(hx + 2.4, hy * side + f * pose.spread, hz), 'bone');
  }
  px.outline();
  return px;
}

// ---- Porter's listening dish

export const DISH_W = 16, DISH_H = 16;
/** Centre of the dish above the hull centre, in local units: behind the pad, on a short mast. */
export const DISH_AT = [-7.2, 0, 8] as const;
const DISH_TILT = 0.18;
const dishSolid: Solid = (x, y, z) => {
  const c = Math.cos(DISH_TILT), q = Math.sin(DISH_TILT);
  const f = x * c + z * q, u = -x * q + z * c, r = Math.hypot(y, u);
  const bowl = Math.max(Math.abs(f - r * r * 0.07) - 0.6, r - 4.5);
  return Math.min(bowl, Math.max(Math.hypot(y, u) - 0.7, Math.abs(f - 1.4) - 1.6), Math.max(Math.hypot(x + 0.6, y) - 0.9, Math.abs(z + 2.6) - 2.6));
};
export function dishFrame(facing: number): Px {
  const px = new Px(DISH_W, DISH_H);
  trace(DISH_W, DISH_H, DISH_W / 2, DISH_H / 2, dishSolid, basis({ yaw: yawOf(facing) }), 7).forEach((p, i) => {
    if (!p) return;
    const c = Math.cos(DISH_TILT), q = Math.sin(DISH_TILT), f = p.x * c + p.z * q, r = Math.hypot(p.y, -p.x * q + p.z * c);
    const front = p.nx * c + p.nz * q > 0;
    px.d[i] = INDEX[r < 0.9 && f > 1.6 ? 'frost' : p.z < -4.2 && r > 3.9 ? 'iron1' : r > 3.6 ? 'iron3' : front ? (p.light > 0.7 ? 'steel' : 'slate') : p.light > 0.4 ? 'iron2' : 'iron1'];
  });
  px.outline();
  return px;
}
export function dishOffset(facing: number): Pt { return project(basis({ yaw: yawOf(facing) }), ...DISH_AT); }

// ================================================================ wall camera

export const CAM_W = 18, CAM_H = 18;
export type CamEye = 'off' | 'calm' | 'wary' | 'seen';
export const CAM_EYES: readonly CamEye[] = ['off', 'calm', 'wary', 'seen'];
// Cameras hang on a wall, and walls are drawn face on, so they are seen from much lower than the drones.
const camSolid: Solid = (x, y, z) => Math.min(
  box(x + 0.6, y, z, 4, 2.6, 2.1, 0.6), box(x + 0.2, y, z - 2.4, 4.9, 3.1, 0.55, 0.3), Math.max(Math.hypot(y, z + 0.1) - 2.1, Math.abs(x - 3.6) - 1.5),
);
const CAM_LENS: Record<CamEye, readonly [ring: ColorName, core: ColorName]> = {
  off: ['black', 'iron0'], calm: ['cyan', 'glow'], wary: ['ink', 'amber3'], seen: ['red2', 'white'],
};
export function cameraFrame(facing: number, eye: CamEye): Px {
  const px = new Px(CAM_W, CAM_H), [ring, core] = CAM_LENS[eye];
  px.stamp(['jiij', 'JjjJ', '.JJ.', '.JJ.', '.qq.'], 7, 1);
  const over = new Px(CAM_W, CAM_H);
  trace(CAM_W, CAM_H, 9, 10, camSolid, basis({ yaw: yawOf(facing), pitch: eye === 'off' ? 0.5 : 0.1 }), 9, 0.24, 0.97).forEach((p, i) => {
    if (!p) return;
    let c: ColorName;
    if (p.x > 3.5 && p.z < 1.8) c = eye === 'wary' ? (Math.abs(p.z) < 0.7 ? core : ring) : Math.max(Math.abs(p.y), Math.abs(p.z)) < (eye === 'seen' ? 0.6 : 1.1) ? core : ring;
    else if (p.z > 1.8) c = p.nz > 0.7 ? 'bone' : p.light > 0 ? 'iron3' : 'iron2';
    else c = p.x < -3.4 ? 'iron0' : p.light > 0.1 ? 'iron2' : 'iron1';
    over.d[i] = INDEX[c];
  });
  over.outline();
  over.d.forEach((c, i) => { if (c) px.d[i] = c; });
  px.outline();
  return px;
}

// ================================================================ small things

export const BOLT_TURNS = 8;
export function boltFrame(turn: number): Px {
  const px = new Px(9, 9), a = (turn / BOLT_TURNS) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
  const at = (f: number, s: number): Pt => [Math.round(4 + f * c - s * q), Math.round(4 + f * q + s * c)];
  for (const f of [0, 1, 2]) px.put(...at(f, 0), f === 1 ? 'iron3' : 'iron2');
  for (const v of [-1, 0, 1]) px.put(...at(-1, v), 'bone');
  px.put(...at(-1, c >= 0 ? -1 : 1), 'white');
  px.outline();
  return px;
}

/** Ellipse with a solid middle and a checkered rim. */
export function shadowFrame(w: number, h: number, solid: number): Px {
  const px = new Px(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2));
    if (d < solid || (d < 1 && (x + y) % 2 === 0)) px.put(x, y, 'ink');
  }
  return px;
}
/** Player and bolt on the ground, then drones from landed to fully up. */
export const SHADOWS = {
  player: [13, 5, 0.72], crawl: [22, 6, 0.75], bolt: [4, 2, 0.6],
  orderly0: [22, 11, 0.86], orderly1: [20, 9, 0.7], orderly2: [16, 7, 0.45],
  porter0: [27, 17, 0.84], porter1: [25, 14, 0.72], porter2: [22, 11, 0.55],
} as const;
export type ShadowName = keyof typeof SHADOWS;

// The light pass dims most colours but leaves glow, amber3 and red3 alone, so every mark is built on those.
/** Marks above a drone share one family: an eye that rests, narrows, looks about, and locks on. */
const GAUGE = ['...GGGGG...', '.GG.....GG.', 'G.........G', 'G.........G', '.GG.....GG.', '...GGGGG...'];
const FILL_ROWS: readonly Pt[] = [[3, 5], [1, 9], [1, 9], [3, 5]];
const fillEye = (px: Px, x: number, y: number, level: number, top: ColorName, body: ColorName) => {
  // Rows 1 to 4 of the outline hold the fill, lowest first.
  for (let i = 0; i < Math.min(4, level); i++) {
    const [dx, w] = FILL_ROWS[3 - i];
    for (let k = 0; k < w; k++) px.put(x + dx + k, y + 4 - i, i === level - 1 ? top : body);
  }
};
export const GLYPH_W = 17, GLYPH_H = 15;
/** Fill levels of the resting and narrowed marks: 0 empty to 4 full. */
export const GLYPH_LEVELS = 5;
export type Glyph = `gauge${number}` | `wary${number}` | `seek${number}` | `lock${number}`;
export function glyphFrame(kind: 'gauge' | 'wary' | 'seek' | 'lock', i: number): Px {
  const px = new Px(GLYPH_W, GLYPH_H);
  if (kind === 'gauge') {
    px.stamp(GAUGE, 3, 6);
    fillEye(px, 3, 6, i, 'amber3', 'amber3');
  } else if (kind === 'wary') {
    // the same eye under a heavy lid that slants straight across it. The lid brightens from left to right as the drone grows surer.
    px.stamp(['...........', 'AkkkkkkkkkA', 'AkkkAYYkkkA', '.AAkAYYkAA.', '...AAAAA...'], 3, 7);
    for (let x = 0; x < 13; x++) {
      const y = 5 + Math.floor(x / 4), c: ColorName = x < Math.round((13 * i) / 4) ? 'amber3' : 'amber1';
      px.put(2 + x, y, c); px.put(2 + x, y + 1, c);
      for (let k = 7; k < y; k++) px.clear(2 + x, k);
    }
  } else if (kind === 'seek') {
    // an open eye glancing side to side between two brackets
    px.stamp(['YY...........YY', 'Y.............Y', '...............', '...............', '...............', '...............', '...............', 'Y.............Y', 'YY...........YY'], 1, 3);
    px.stamp(GAUGE.map((r) => r.replaceAll('G', 'Y')), 3, 5);
    px.stamp(['AAA', 'AYA', 'AYA', 'AAA'], [4, 7, 10, 7][i], 6);
  } else {
    // locked on: a hard diamond with a square pupil, closing in
    px.stamp([
      '......P......', '.....PPP.....', '....PPRPP....', '..PPRkkkRPP..', 'PPPRRkPkRRPPP', '..PPRkkkRPP..', '....PPRPP....', '.....PPP.....', '......P......',
    ], 2, 3);
    if (i === 1) { px.stamp(['P', 'P'], 8, 1); px.stamp(['P', 'P'], 8, 12); }
  }
  px.outline();
  return px;
}

export function puffFrame(i: number): Px {
  const px = new Px(8, 8);
  px.stamp([
    ['...', '.fm', '.mz'], ['.ff.', 'ffmm', 'fmmz', '.mz.'], ['.m.mz.', 'm.m.z.', '.m.z.z', 'z.z.z.', '.z.z..'], ['z...z.', '......', '.z...z', '...z..'],
  ][i], [2, 2, 1, 1][i], [2, 2, 1, 2][i]);
  return px;
}
export const PUFFS = 4;

export function aimFrame(kind: 'dot' | 'speck' | 'cross0' | 'cross1'): Px {
  const px = new Px(13, 13);
  if (kind === 'dot') px.stamp(['GG', 'GC'], 6, 6);
  else if (kind === 'speck') px.stamp(['G'], 6, 6);
  else {
    const o = kind === 'cross0' ? 2 : 3;
    for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let k = 0; k < 2; k++) px.put(6 + x * (o + k), 6 + y * (o + k), k ? 'cyan' : 'glow');
    px.put(6, 6, 'glow');
  }
  px.outline();
  return px;
}

// ================================================================ registration

export const ACTOR_TEX = { player: 'actors-player', playerDark: 'actors-player-dark', orderly: 'actors-orderly', porter: 'actors-porter', bits: 'actors-bits' } as const;

/** Packs equal-sized rows of frames into one canvas texture. */
function atlas(scene: Phaser.Scene, key: string, frames: readonly (readonly [string, Px])[], width: number): void {
  if (scene.textures.exists(key)) return;
  const at: Pt[] = [];
  let x = 0, y = 0, row = 0;
  for (const [, f] of frames) {
    if (x + f.w > width) { x = 0; y += row; row = 0; }
    at.push([x, y]);
    x += f.w; row = Math.max(row, f.h);
  }
  const tex = scene.textures.createCanvas(key, width, y + row);
  if (!tex) throw new Error(`Could not create texture ${key}`);
  const img = tex.context.createImageData(width, y + row);
  const rgb = NAMES.map((n) => PALETTE[n]);
  frames.forEach(([name, f], n) => {
    const [fx, fy] = at[n];
    for (let i = 0; i < f.d.length; i++) {
      if (!f.d[i]) continue;
      const v = rgb[f.d[i] - 1], o = ((fy + Math.floor(i / f.w)) * width + fx + (i % f.w)) * 4;
      img.data[o] = v >> 16; img.data[o + 1] = (v >> 8) & 255; img.data[o + 2] = v & 255; img.data[o + 3] = 255;
    }
    tex.add(name, 0, fx, fy, f.w, f.h);
  });
  tex.context.putImageData(img, 0, 0);
  tex.refresh();
}

/** Draws every actor texture. Later calls do nothing. */
export function bakeActors(scene: Phaser.Scene): void {
  if (Object.values(ACTOR_TEX).every((k) => scene.textures.exists(k))) return;

  const player: [string, Px][] = [];
  for (const anim of Object.keys(PLAYER_ANIMS) as PlayerAnim[]) for (const dir of DIRS) for (let i = 0; i < PLAYER_ANIMS[anim]; i++) {
    player.push([`${anim}/${dir}/${i}`, playerFrame(anim, dir, i)]);
    if (anim === 'idle') player.push([`blink/${dir}/${i}`, playerFrame(anim, dir, i, true)]);
  }
  atlas(scene, ACTOR_TEX.player, player, 512);
  for (const [, px] of player) px.recolor(DARK_ADAPTED);
  atlas(scene, ACTOR_TEX.playerDark, player, 512);

  for (const type of ['orderly', 'porter'] as const) {
    const list: [string, Px][] = [];
    for (let f = 0; f < FACINGS; f++) for (let l = 0 as Lean; l < LEANS.length; l++) for (const eye of l === 6 ? EYES.slice(0, 2) : EYES) {
      list.push([`${f}/${l}/${eye}`, droneFrame(type, f, l as Lean, eye)]);
    }
    atlas(scene, ACTOR_TEX[type], list, 1024);
  }
  traces.clear();

  const bits: [string, Px][] = [];
  for (let f = 0; f < FACINGS; f++) {
    for (let a = 0; a < ARM_STAGES; a++) bits.push([`arms/${f}/${a}`, armFrame(f, a)]);
    bits.push([`dish/${f}`, dishFrame(f)]);
    for (const eye of CAM_EYES) bits.push([`cam/${f}/${eye}`, cameraFrame(f, eye)]);
  }
  for (let i = 0; i < BOLT_TURNS; i++) bits.push([`bolt/${i}`, boltFrame(i)]);
  for (const [name, [w, h, solid]] of Object.entries(SHADOWS)) bits.push([`shadow/${name}`, shadowFrame(w, h, solid)]);
  for (let i = 0; i < GLYPH_LEVELS; i++) bits.push([`gauge${i}`, glyphFrame('gauge', i)], [`wary${i}`, glyphFrame('wary', i)]);
  for (let i = 0; i < 4; i++) bits.push([`seek${i}`, glyphFrame('seek', i)]);
  for (let i = 0; i < 2; i++) bits.push([`lock${i}`, glyphFrame('lock', i)]);
  for (let i = 0; i < PUFFS; i++) bits.push([`puff${i}`, puffFrame(i)]);
  for (const k of ['dot', 'speck', 'cross0', 'cross1'] as const) bits.push([`aim/${k}`, aimFrame(k)]);
  atlas(scene, ACTOR_TEX.bits, bits, 512);
}
