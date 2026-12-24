// Indexed pixel canvas used by all environment art. Every pixel is one palette colour or empty,
// so nothing drawn here can be blurred, blended or off-palette.
import type Phaser from 'phaser';
import { PALETTE, type ColorName } from './palette';

export type C = ColorName;
const NAMES = Object.keys(PALETTE) as C[];
const INDEX = Object.fromEntries(NAMES.map((n, i) => [n, i + 1])) as Record<C, number>;
/** ABGR words for ImageData, by index. 0 is transparent. */
const WORDS = new Uint32Array(NAMES.length + 1);
NAMES.forEach((n, i) => {
  const v = PALETTE[n];
  WORDS[i + 1] = (0xff000000 | ((v & 0xff) << 16) | (v & 0xff00) | (v >> 16)) >>> 0;
});

const DARKER: Record<C, C> = {
  ink: 'ink', black: 'ink', coal: 'black', navy: 'coal', slate: 'navy', steel: 'slate', haze: 'steel', mist: 'haze', frost: 'mist',
  teal0: 'black', teal1: 'teal0', cyan: 'teal1', glow: 'cyan',
  amber0: 'black', amber1: 'amber0', amber2: 'amber1', amber3: 'amber2',
  red0: 'black', red1: 'red0', red2: 'red1', red3: 'red2',
  iron0: 'black', iron1: 'iron0', iron2: 'iron1', iron3: 'iron2', bone: 'iron3', white: 'bone',
  skin1: 'amber0', skin2: 'skin1', moss0: 'coal', moss1: 'moss0', moss2: 'moss1',
};
/**
 * The light pass lets glow, cyan, amber2-3, red2-3 and white shine in the dark, so painted surfaces must never
 * reach them: highlights on paint stop at skin2, haze or bone. Name those colours outright for lamps and screens.
 */
const LIGHTER: Record<C, C> = {
  ink: 'black', black: 'coal', coal: 'navy', navy: 'slate', slate: 'steel', steel: 'haze', haze: 'mist', mist: 'frost', frost: 'bone',
  teal0: 'teal1', teal1: 'haze', cyan: 'glow', glow: 'white',
  amber0: 'amber1', amber1: 'skin2', amber2: 'amber3', amber3: 'white',
  red0: 'red1', red1: 'skin1', red2: 'red3', red3: 'white',
  iron0: 'iron1', iron1: 'iron2', iron2: 'iron3', iron3: 'bone', bone: 'bone', white: 'white',
  skin1: 'skin2', skin2: 'bone', moss0: 'moss1', moss1: 'moss2', moss2: 'bone',
};
const table = (m: Record<C, C>): Uint8Array => {
  const t = new Uint8Array(NAMES.length + 1);
  NAMES.forEach((n, i) => { t[i + 1] = INDEX[m[n]]; });
  return t;
};
const DARK_T = table(DARKER);
const LIGHT_T = table(LIGHTER);
export const darker = (c: C, n = 1): C => (n <= 0 ? c : darker(DARKER[c], n - 1));
export const lighter = (c: C, n = 1): C => (n <= 0 ? c : lighter(LIGHTER[c], n - 1));

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered dither: true for `level` out of 16 pixels. */
export const bayer = (x: number, y: number, level: number): boolean => BAYER[(y & 3) * 4 + (x & 3)] < level;

/** Stable 0..1 value for a position. */
export function hash(x: number, y: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
export const pick = <T>(list: readonly T[], x: number, y: number, seed = 0): T => list[Math.floor(hash(x, y, seed) * list.length)];

/** Smooth value noise, 0..1. */
export function noise(x: number, y: number, size: number, seed = 0): number {
  const gx = Math.floor(x / size), gy = Math.floor(y / size);
  let fx = x / size - gx, fy = y / size - gy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(gx, gy, seed), b = hash(gx + 1, gy, seed), c = hash(gx, gy + 1, seed), d = hash(gx + 1, gy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export class Rng {
  private s: number;
  constructor(seed: string | number) {
    let h = 2166136261;
    for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    this.s = h >>> 0;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Whole number from a to b, both included. */
  int(a: number, b: number): number { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number): boolean { return this.next() < p; }
  of<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)]; }
}

// 3x5 lettering for signs, labels and stencils.
const GLYPHS: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101011001', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101011', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  0: '010101101101010', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110',
  6: '011100110101010', 7: '111001010010010', 8: '010101010101010', 9: '010101011001110',
  '-': '000000111000000', '.': '000000000000010', ':': '000010000010000', '/': '001001010100100', '>': '100010001010100', '<': '001010100010001', '+': '000010111010000', '%': '101001010100101',
};
export const textWidth = (s: string): number => s.length * 4 - 1;

// 5x7 capitals for lettering painted on walls and floors.
const CAPS: Record<string, string> = {
  'A': '..#../.#.#./.#.#./#...#/#####/#...#/#...#',
  'B': '####./#...#/#...#/####./#...#/#...#/####.',
  'C': '.####/#..../#..../#..../#..../#..../.####',
  'D': '####./#...#/#...#/#...#/#...#/#...#/####.',
  'E': '#####/#..../#..../####./#..../#..../#####',
  'F': '#####/#..../#..../####./#..../#..../#....',
  'G': '.####/#..../#..../#..##/#...#/#...#/.####',
  'H': '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  'I': '###/.#./.#./.#./.#./.#./###',
  'J': '..###/...#./...#./...#./...#./#..#./.##..',
  'K': '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  'L': '#..../#..../#..../#..../#..../#..../#####',
  'M': '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  'N': '#...#/##..#/#.#.#/#.#.#/#..##/#...#/#...#',
  'O': '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  'P': '####./#...#/#...#/####./#..../#..../#....',
  'Q': '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  'R': '####./#...#/#...#/####./#.#../#..#./#...#',
  'S': '.####/#..../#..../.###./....#/....#/####.',
  'T': '#####/..#../..#../..#../..#../..#../..#..',
  'U': '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  'V': '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
  'W': '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#',
  'X': '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  'Y': '#...#/#...#/.#.#./..#../..#../..#../..#..',
  'Z': '#####/....#/...#./..#../.#.../#..../#####',
  '0': '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
  '1': '.#./##./.#./.#./.#./.#./###',
  '2': '.###./#...#/....#/..##./.#.../#..../#####',
  '3': '####./....#/....#/.###./....#/....#/####.',
  '4': '#..#./#..#./#..#./#####/...#./...#./...#.',
  '5': '#####/#..../####./....#/....#/#...#/.###.',
  '6': '.###./#..../####./#...#/#...#/#...#/.###.',
  '7': '#####/....#/...#./..#../..#../..#../..#..',
  '8': '.###./#...#/#...#/.###./#...#/#...#/.###.',
  '9': '.###./#...#/#...#/.####/....#/....#/.###.',
  '-': '.../.../.../###/.../.../...',
  ' ': '.../.../.../.../.../.../...',
};
const capRows = (ch: string): string[] => (CAPS[ch] ?? CAPS[' ']).split('/');
/** Heavy strokes make each letter one pixel wider. */
export const capsWidth = (s: string, scale = 1): number => [...s].reduce((n, ch) => n + (capRows(ch)[0].length + 2) * scale, 0) - scale;

export class Px {
  readonly d: Uint8Array;
  constructor(readonly w: number, readonly h: number) { this.d = new Uint8Array(w * h); }

  has(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[y * this.w + x] !== 0; }
  get(x: number, y: number): C | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    const i = this.d[y * this.w + x];
    return i ? NAMES[i - 1] : null;
  }
  set(x: number, y: number, c: C | null): this {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c ? INDEX[c] : 0;
    return this;
  }
  /** Several single pixels of one colour: x0,y0,x1,y1... */
  dots(c: C | null, ...xy: number[]): this { for (let i = 0; i < xy.length; i += 2) this.set(xy[i], xy[i + 1], c); return this; }
  rect(x: number, y: number, w: number, h: number, c: C | null): this {
    const v = c ? INDEX[c] : 0;
    const x0 = Math.max(0, x), x1 = Math.min(this.w, x + w);
    if (x1 <= x0) return this;
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) this.d.fill(v, j * this.w + x0, j * this.w + x1);
    return this;
  }
  hl(x: number, y: number, len: number, c: C | null): this { return this.rect(x, y, len, 1, c); }
  vl(x: number, y: number, len: number, c: C | null): this { return this.rect(x, y, 1, len, c); }
  frame(x: number, y: number, w: number, h: number, c: C): this { return this.hl(x, y, w, c).hl(x, y + h - 1, w, c).vl(x, y, h, c).vl(x + w - 1, y, h, c); }
  line(x0: number, y0: number, x1: number, y1: number, c: C): this {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy, x = x0, y = y0;
    for (;;) {
      this.set(x, y, c);
      if (x === x1 && y === y1) return this;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x += sx; }
      if (e2 <= dx) { e += dx; y += sy; }
    }
  }
  /** Filled ellipse inside the box x,y,w,h. */
  oval(x: number, y: number, w: number, h: number, c: C | null, level = 16): this {
    const rx = w / 2, ry = h / 2, cx = x + rx - 0.5, cy = y + ry - 0.5;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const u = (i - cx) / rx, v = (j - cy) / ry;
      if (u * u + v * v <= 1.0 && (level >= 16 || bayer(i, j, level))) this.set(i, j, c);
    }
    return this;
  }
  ring(x: number, y: number, w: number, h: number, c: C): this {
    const t = new Px(this.w, this.h).oval(x, y, w, h, c);
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      if (t.has(i, j) && !(t.has(i - 1, j) && t.has(i + 1, j) && t.has(i, j - 1) && t.has(i, j + 1))) this.set(i, j, c);
    }
    return this;
  }
  dither(x: number, y: number, w: number, h: number, c: C, level: number): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (bayer(i, j, level)) this.set(i, j, c);
    return this;
  }
  /** Moves existing pixels down (or up, for negative steps) their colour ramp. */
  shade(x: number, y: number, w: number, h: number, steps = 1, level = 16): this {
    const t = steps > 0 ? DARK_T : LIGHT_T;
    const n = Math.abs(steps);
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) {
      if (level < 16 && !bayer(i, j, level)) continue;
      const k = j * this.w + i;
      for (let s = 0; s < n; s++) this.d[k] = t[this.d[k]];
    }
    return this;
  }
  shadeAt(x: number, y: number, steps = 1): this { return this.shade(x, y, 1, 1, steps); }
  blit(s: Px, x: number, y: number, o: { flip?: boolean; sx?: number; sy?: number; sw?: number; sh?: number } = {}): this {
    const sx = o.sx ?? 0, sy = o.sy ?? 0, sw = o.sw ?? s.w - sx, sh = o.sh ?? s.h - sy;
    for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
      const u = sx + (o.flip ? sw - 1 - i : i), v = sy + j;
      if (u < 0 || v < 0 || u >= s.w || v >= s.h) continue;
      const c = s.d[v * s.w + u];
      const X = x + i, Y = y + j;
      if (c && X >= 0 && Y >= 0 && X < this.w && Y < this.h) this.d[Y * this.w + X] = c;
    }
    return this;
  }
  /** Hand-placed pixels: one character each, '.' or ' ' leaves what is there. */
  art(x: number, y: number, rows: readonly string[], key: Record<string, C>): this {
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = key[r[i]]; if (c) this.set(x + i, y + j, c); } });
    return this;
  }
  text(x: number, y: number, s: string, c: C): this {
    [...s].forEach((ch, n) => {
      const g = GLYPHS[ch];
      if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') this.set(x + n * 4 + (i % 3), y + Math.floor(i / 3), c);
    });
    return this;
  }
  /** Heavy 7 px capitals, optionally enlarged by whole numbers. */
  caps(x: number, y: number, s: string, c: C, scale = 1): this {
    for (const ch of s) {
      const g = capRows(ch);
      g.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') this.rect(x + i * scale, y + j * scale, scale * 2, scale, c); });
      x += (g[0].length + 2) * scale;
    }
    return this;
  }
  /** Dark line around the outside of the shape. Without a colour it is a deep shade of what it touches. */
  outline(c?: C): this {
    const src = this.d.slice();
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : src[y * this.w + x]);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (at(x, y)) continue;
      const n = at(x, y + 1) || at(x + 1, y) || at(x - 1, y) || at(x, y - 1);
      if (!n) continue;
      if (c) { this.d[y * this.w + x] = INDEX[c]; continue; }
      const below = !at(x, y + 1) && at(x, y - 1);
      this.d[y * this.w + x] = below ? INDEX.ink : DARK_T[DARK_T[DARK_T[n]]];
    }
    return this;
  }
  recolor(map: Partial<Record<C, C>>): this {
    const t = new Uint8Array(NAMES.length + 1).map((_, i) => i);
    for (const [a, b] of Object.entries(map)) t[INDEX[a as C]] = INDEX[b as C];
    for (let i = 0; i < this.d.length; i++) this.d[i] = t[this.d[i]];
    return this;
  }
  clone(): Px { const p = new Px(this.w, this.h); p.d.set(this.d); return p; }
  crop(x: number, y: number, w: number, h: number): Px { return new Px(w, h).blit(this, 0, 0, { sx: x, sy: y, sw: w, sh: h }); }

  paint(ctx: CanvasRenderingContext2D, x = 0, y = 0): void {
    const img = ctx.createImageData(this.w, this.h);
    const out = new Uint32Array(img.data.buffer);
    for (let i = 0; i < this.d.length; i++) out[i] = WORDS[this.d[i]];
    ctx.putImageData(img, x, y);
  }
  toTexture(scene: Phaser.Scene, key: string): void {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const t = scene.textures.createCanvas(key, this.w, this.h)!;
    this.paint(t.context);
    t.refresh();
  }
}

/** Collects sprites and packs them into one texture, so a whole room draws in very few batches. */
export class Atlas {
  private list: { name: string; px: Px }[] = [];
  add(name: string, px: Px): void { this.list.push({ name, px }); }
  bake(scene: Phaser.Scene, key: string, width = 1024): void {
    const items = [...this.list].sort((a, b) => b.px.h - a.px.h);
    let x = 0, y = 0, row = 0;
    const at = items.map(({ px }) => {
      if (x + px.w + 1 > width) { x = 0; y += row + 1; row = 0; }
      const p = { x, y };
      x += px.w + 1;
      row = Math.max(row, px.h);
      return p;
    });
    const size = 2 ** Math.ceil(Math.log2(Math.max(16, y + row)));
    const t = scene.textures.createCanvas(key, width, size)!;
    items.forEach(({ name, px }, i) => {
      px.paint(t.context, at[i].x, at[i].y);
      t.add(name, 0, at[i].x, at[i].y, px.w, px.h);
    });
    t.refresh();
  }
}
