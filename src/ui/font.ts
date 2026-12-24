// Lettering. Two original faces, both drawn here as pixels:
//  - text:  a small proportional face for reading. Hand-set, five pixels to the x-height.
//  - plate: a tall stencil for signs and headings. Every letter is sliced at the same height, as if one long
//           cable had been let into the sheet it was cut from. It is built from measurements, not enlarged, so
//           each size is drawn on the pixel grid.
import Phaser from 'phaser';

/** Keys for Phaser's bitmap text. Sizes are the ones returned by `faceOf(key).size`. */
export const FONT = { text: 'bs-text', head: 'bs-head', big: 'bs-big', title: 'bs-title', poster: 'bs-poster' } as const;
export type FontKey = (typeof FONT)[keyof typeof FONT];

/** One drawn character: rows of 0/1, and where its top row sits on the line. */
export interface Glyph { w: number; h: number; top: number; bits: Uint8Array }
export interface Face {
  key: FontKey;
  /** Height of capitals; also Phaser's nominal font size. */
  size: number;
  lineHeight: number;
  /** Pixels between letters. */
  gap: number;
  space: number;
  glyphs: Map<string, Glyph>;
  /** 'AB' -> pixels to add between A and B. */
  kern: Map<string, number>;
  /** Only for plate faces: the rows removed by the slice. */
  slice: { y: number; h: number } | null;
  /** Position of each glyph in the baked sheet. */
  cells: Map<string, { x: number; y: number }>;
  sheet: HTMLCanvasElement;
}

// ------------------------------------------------------------------ text face
// Rows top to bottom, separated by spaces. '@n' skips n rows first. Capitals fill rows 0-6; 7-8 are for tails.
const TEXT: Record<string, string> = {
  A: '.###. #...# #...# ##### #...# #...# #...#', B: '####. #...# #...# ####. #...# #...# ####.',
  C: '.###. #...# #.... #.... #.... #...# .###.', D: '####. #...# #...# #...# #...# #...# ####.',
  E: '#### #... #... ###. #... #... ####', F: '#### #... #... ###. #... #... #...',
  G: '.###. #...# #.... #.### #...# #...# .###.', H: '#...# #...# #...# ##### #...# #...# #...#',
  I: '### .#. .#. .#. .#. .#. ###', J: '..## ...# ...# ...# ...# #..# .##.',
  K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#', L: '#... #... #... #... #... #... ####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#', N: '#...# ##..# ##..# #.#.# #..## #..## #...#',
  O: '.###. #...# #...# #...# #...# #...# .###.', P: '####. #...# #...# ####. #.... #.... #....',
  Q: '.###. #...# #...# #...# #.#.# #..#. .##.#', R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.###. #...# #.... .###. ....# #...# .###.', T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  U: '#...# #...# #...# #...# #...# #...# .###.', V: '#...# #...# #...# #...# .#.#. .#.#. ..#..',
  W: '#...# #...# #...# #.#.# #.#.# ##.## #...#', X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..', Z: '##### ....# ...#. ..#.. .#... #.... #####',
  a: '@2 .##. ...# .### #..# .###', b: '#... #... ###. #..# #..# #..# ###.', c: '@2 .### #... #... #... .###',
  d: '...# ...# .### #..# #..# #..# .###', e: '@2 .##. #..# #### #... .###', f: '.## .#. ### .#. .#. .#. .#.',
  g: '@2 .### #..# #..# #..# .### ...# ###.', h: '#... #... ###. #..# #..# #..# #..#', i: '# . # # # # #',
  j: '.# .. .# .# .# .# .# .# #.', k: '#... #... #..# #.#. ##.. #.#. #..#', l: '#. #. #. #. #. #. .#',
  m: '@2 ####. #.#.# #.#.# #.#.# #.#.#', n: '@2 ###. #..# #..# #..# #..#', o: '@2 .##. #..# #..# #..# .##.',
  p: '@2 ###. #..# #..# #..# ###. #... #...', q: '@2 .### #..# #..# #..# .### ...# ...#', r: '@2 #.# ##. #.. #.. #..',
  s: '@2 .### #... .##. ...# ###.', t: '.#. .#. ### .#. .#. .#. ..#', u: '@2 #..# #..# #..# #..# .###',
  v: '@2 #...# #...# .#.#. .#.#. ..#..', w: '@2 #...# #.#.# #.#.# #.#.# .#.#.', x: '@2 #..# #..# .##. #..# #..#',
  y: '@2 #..# #..# #..# #..# .### ...# ###.', z: '@2 #### ...# .##. #... ####',
  '0': '.##. #..# #..# #..# #..# #..# .##.', '1': '.#.. ##.. .#.. .#.. .#.. .#.. ###.', '2': '.##. #..# ...# ..#. .#.. #... ####',
  '3': '###. ...# ...# .##. ...# ...# ###.', '4': '#..# #..# #..# #### ...# ...# ...#', '5': '#### #... ###. ...# ...# #..# .##.',
  '6': '.##. #... #... ###. #..# #..# .##.', '7': '#### ...# ...# ..#. ..#. .#.. .#..', '8': '.##. #..# #..# .##. #..# #..# .##.',
  '9': '.##. #..# #..# .### ...# ...# .##.',
  '.': '@6 #', ',': '@6 .# .# #.', ':': '@3 # . . #', ';': '@3 .# .. .. .# .# #.', '!': '# # # # # . #', '?': '.##. #..# ...# ..#. .#.. .... .#..',
  "'": '# #', '"': '#.# #.#', '-': '@4 ###', '_': '@7 ####', '+': '@2 ..#.. ..#.. ##### ..#.. ..#..', '=': '@3 #### .... ####',
  '/': '...# ...# ..#. ..#. .#.. .#.. #... #...', '\\': '#... #... .#.. .#.. ..#. ..#. ...# ...#', '|': '# # # # # # # # #',
  '(': '.# #. #. #. #. #. #. .#', ')': '#. .# .# .# .# .# .# #.', '[': '## #. #. #. #. #. #. ##', ']': '## .# .# .# .# .# .# ##',
  '<': '@1 ...# ..#. .#.. ..#. ...#', '>': '@1 #... .#.. ..#. .#.. #...', '*': '@1 #.#.# .###. ##### .###. #.#.#',
  '#': '@1 .#.#. ##### .#.#. ##### .#.#.', '%': '#...# ...#. ...#. ..#.. .#... .#... #...#', '&': '.##.. #..#. #..#. .##.. #..## #..#. .##.#',
  '@': '.###. #...# #.### #.#.# #.### #.... .###.', '$': '..#.. .#### #.#.. .###. ..#.# ####. ..#..', '^': '.#. #.#', '`': '#. .#',
  '~': '@3 .#..# #.##.', '{': '.## .#. .#. #.. .#. .#. .##', '}': '##. .#. .#. ..# .#. .#. ##.',
  '\u00b7': '@3 #', '\u00d7': '@2 #...# .#.#. ..#.. .#.#. #...#', '\u2026': '@6 #.#.#', '\u00b0': '.#. #.# .#.',
  '\u2190': '@1 ..#.. .#... ##### .#... ..#..', '\u2192': '@1 ..#.. ...#. ##### ...#. ..#..',
  '\u2191': '..#.. .###. #.#.# ..#.. ..#.. ..#..', '\u2193': '@1 ..#.. ..#.. ..#.. #.#.# .###. ..#..',
};
function readText(src: string): Glyph {
  const parts = src.split(' ');
  const top = parts[0][0] === '@' ? Number(parts.shift()!.slice(1)) : 0;
  const w = parts[0].length, h = parts.length;
  const bits = new Uint8Array(w * h);
  parts.forEach((row, y) => { for (let x = 0; x < w; x++) if (row[x] === '#') bits[y * w + x] = 1; });
  return { w, h, top, bits };
}

// ------------------------------------------------------------------ plate face
interface Cut {
  /** Height, normal letter width, stem, bar, corner cut. */
  h: number; w: number; s: number; b: number; c: number;
  /** Top of the middle bar, top and height of the slice, space between letters. */
  mid: number; cut: number; slit: number; gap: number;
}
type Corners = { tl?: number; tr?: number; br?: number; bl?: number };
class Sheet {
  bits: Uint8Array;
  constructor(readonly w: number, readonly h: number) { this.bits = new Uint8Array(w * h); }
  box(x: number, y: number, w: number, h: number, k: Corners = {}, v = 1): this {
    for (let j = 0; j < h; j++) {
      const l = Math.max(0, (k.tl ?? 0) - j, (k.bl ?? 0) - (h - 1 - j));
      const r = Math.max(0, (k.tr ?? 0) - j, (k.br ?? 0) - (h - 1 - j));
      for (let i = l; i < w - r; i++) this.set(x + i, y + j, v);
    }
    return this;
  }
  /** Slanted stroke: `t` wide on every row, its left edge running from x0 to x1. */
  slant(x0: number, y0: number, x1: number, y1: number, t: number): this {
    const n = y1 - y0;
    for (let j = 0; j < n; j++) {
      const x = Math.round(x0 + ((x1 - x0) * j) / Math.max(1, n - 1));
      for (let i = 0; i < t; i++) this.set(x + i, y0 + j, 1);
    }
    return this;
  }
  set(x: number, y: number, v: number): void { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.bits[y * this.w + x] = v; }
}
function plateGlyph(ch: string, m: Cut): Glyph | null {
  const { h: H, w: W, s, b, c, mid } = m;
  const ci = Math.max(0, Math.round(c - s * 0.59));
  const iw = W - 2 * s;
  const low = mid + b; // first row under the middle bar
  const all = { tl: c, tr: c, br: c, bl: c }, allIn = { tl: ci, tr: ci, br: ci, bl: ci };
  const make = (w: number, draw: (p: Sheet) => void): Glyph => {
    const p = new Sheet(w, H);
    draw(p);
    if (/[A-Z0-9&?]/.test(ch)) p.box(0, m.cut, w, m.slit, {}, 0);
    return { w, h: H, top: 0, bits: p.bits };
  };
  const ring = (p: Sheet): Sheet => p.box(0, 0, W, H, all).box(s, b, iw, H - 2 * b, allIn, 0);
  const mouth = Math.round(H * 0.3), jaw = H - mouth;
  const wide = 3 * s + 2 * Math.max(2, Math.round(iw * 0.62));
  switch (ch) {
    case 'A': return make(W, (p) => p.box(0, 0, W, H, { tl: c, tr: c }).box(s, b, iw, H - b, { tl: ci, tr: ci }, 0).box(s, mid, iw, b));
    case 'B': return make(W, (p) => {
      p.box(0, 0, W, H, { tr: c, br: c }).box(s, b, iw, mid - b, { tr: ci, br: ci }, 0).box(s, low, iw, H - low - b, { tr: ci, br: ci }, 0);
      const n = Math.max(1, Math.round(s / 2));
      for (let i = 0; i < n; i++) p.box(W - 1 - i, mid + Math.floor(b / 2) - (n - 1 - i), 1, 2 * (n - 1 - i) + 1 + (b % 2 ? 0 : 1), {}, 0);
    });
    case 'C': return make(W, (p) => ring(p).box(W - s, mouth, s, jaw - mouth, {}, 0));
    case 'D': return make(W, (p) => p.box(0, 0, W, H, { tr: c, br: c }).box(s, b, iw, H - 2 * b, { tr: ci, br: ci }, 0));
    case 'E': return make(W - 1, (p) => p.box(0, 0, s, H).box(0, 0, W, b).box(0, mid, W - Math.max(2, s >> 1), b).box(0, H - b, W, b));
    case 'F': return make(W - 1, (p) => p.box(0, 0, s, H).box(0, 0, W, b).box(0, mid, W - Math.max(2, s >> 1), b));
    case 'G': return make(W, (p) => ring(p).box(W - s, mouth, s, mid - mouth, {}, 0).box(W - s - Math.ceil(iw / 2), mid, s + Math.ceil(iw / 2), b));
    case 'H': return make(W, (p) => p.box(0, 0, s, H).box(W - s, 0, s, H).box(s, mid, iw, b));
    case 'I': return make(s, (p) => p.box(0, 0, s, H));
    case 'J': return make(W - 1, (p) => p.box(0, 0, W - 1, H, { br: c, bl: c }).box(s, 0, iw - 1, H - b, { br: ci, bl: ci }, 0).box(0, 0, s, jaw, {}, 0));
    case 'K': return make(W, (p) => {
      const t = Math.round(iw + s * 0.4), j = mid + (b >> 1);
      p.box(0, 0, s, H).box(s, mid, Math.ceil(iw / 2), b);
      p.box(W - s, 0, s, j - t).slant(W - s, j - t, W - s - iw, j + 1, s);
      p.slant(W - s - iw, j, W - s, j + t, s).box(W - s, j + t, s, H - j - t);
    });
    case 'L': return make(W - 2, (p) => p.box(0, 0, s, H).box(0, H - b, W - 2, b));
    case 'M': return make(wide, (p) => {
      const cx = (wide - s) / 2, d = Math.round(H * 0.5);
      p.box(0, 0, s, H).box(wide - s, 0, s, H).slant(0, 0, cx, d, s).slant(wide - s, 0, cx, d, s);
    });
    case 'N': { const n = W + Math.round(s * 0.5); return make(n, (p) => p.box(0, 0, s, H).box(n - s, 0, s, H).slant(0, Math.round(H * 0.08), n - s, Math.round(H * 0.92), s)); }
    case 'O': case '0': return make(W, (p) => ring(p));
    case 'P': return make(W, (p) => p.box(0, 0, s, H).box(0, 0, W, low, { tr: c, br: c }).box(s, b, iw, mid - b, { tr: ci, br: ci }, 0));
    case 'Q': return make(W, (p) => ring(p).slant(W - s - Math.ceil(iw * 0.6), H - b - s, W - s + 1, H, Math.max(2, s - 1)));
    case 'R': return make(W, (p) => p.box(0, 0, s, H).box(0, 0, W, low, { tr: c, br: Math.max(1, c >> 1) }).box(s, b, iw, mid - b, { tr: ci, br: ci }, 0)
      .box(W - s, low, s, H - low, { tr: Math.max(1, c >> 1) }).box(W - s - 1, low, 1, Math.max(1, c >> 1)));
    case 'S': return make(W, (p) => p.box(0, 0, W, low, { tl: c, tr: c, bl: c }).box(s, b, iw, mid - b, { tl: ci, tr: ci, bl: ci }, 0).box(W - s, Math.round(H * 0.24), s, mid - Math.round(H * 0.24), {}, 0)
      .box(0, low, W, H - low, { br: c, bl: c }).box(W - Math.max(1, c - b), mid, Math.max(1, c - b), Math.max(1, c - b), { bl: Math.max(1, c - b) }, 0)
      .box(s, low, iw, H - low - b, { tr: ci, br: ci, bl: ci }, 0).box(0, low, s, H - Math.round(H * 0.24) - low, {}, 0));
    case 'T': return make(W, (p) => p.box(0, 0, W, b).box((W - s) >> 1, 0, s, H));
    case 'U': return make(W, (p) => p.box(0, 0, W, H, { br: c, bl: c }).box(s, 0, iw, H - b, { br: ci, bl: ci }, 0));
    case 'V': return make(W, (p) => { const k = Math.round(H * 0.5); p.box(0, 0, s, k).box(W - s, 0, s, k).slant(0, k, (W - s) / 2, H, s).slant(W - s, k, (W - s) / 2, H, s); });
    case 'W': return make(wide, (p) => { const cx = (wide - s) / 2, d = Math.round(H * 0.5); p.box(0, 0, s, H).box(wide - s, 0, s, H).slant(cx, H - d, 0, H, s).slant(cx, H - d, wide - s, H, s); });
    case 'X': return make(W, (p) => {
      const j = mid + (b >> 1), t = Math.round(iw + s * 0.6), x = (W - s) / 2;
      p.box(0, 0, s, j - t).box(W - s, 0, s, j - t).slant(0, j - t, x, j + 1, s).slant(W - s, j - t, x, j + 1, s);
      p.slant(x, j, 0, j + t, s).slant(x, j, W - s, j + t, s).box(0, j + t, s, H).box(W - s, j + t, s, H);
    });
    case 'Y': return make(W, (p) => { const j = low, t = Math.round(iw + s * 0.4), x = (W - s) / 2; p.box(0, 0, s, j - t).box(W - s, 0, s, j - t).slant(0, j - t, x, j, s).slant(W - s, j - t, x, j, s).box(x, j - 1, s, H); });
    case 'Z': return make(W, (p) => p.box(0, 0, W, b).box(0, H - b, W, b).slant(W - s, b - 1, 0, H - b + 1, s));
    case '1': return make(W, (p) => { const x = Math.ceil((W - s) / 2); p.box(x, 0, s, H).box(x - Math.ceil(iw / 2) - 1, b >> 1, Math.ceil(iw / 2) + 1, b, { tl: b - 1 }); });
    case '2': return make(W, (p) => p.box(0, 0, W, low, { tl: c, tr: c, br: c }).box(s, b, iw, mid - b, { tl: ci, tr: ci, br: ci }, 0).box(0, Math.round(H * 0.26), s, mid - Math.round(H * 0.26), {}, 0)
      .box(0, mid, W - c, b).box(0, mid, s, H - mid, { tl: Math.min(c, b) }).box(0, H - b, W, b));
    case '3': return make(W, (p) => { p.box(0, 0, W, low, { tl: c, tr: c, br: 1 }).box(0, b, W - s, mid - b, { tr: ci, br: 1 }, 0).box(0, b, s, Math.round(H * 0.26) - b).box(0, low, W, H - low, { tr: 1, br: c, bl: c }).box(0, low, W - s, H - low - b, { br: ci }, 0).box(0, jaw, s, H - b - jaw).box(0, mid, s, b, {}, 0); });
    case '4': return make(W, (p) => p.box(0, 0, s, low).box(W - s, 0, s, H).box(0, mid, W, b));
    case '5': return make(W, (p) => p.box(0, 0, W, b).box(0, 0, s, low).box(0, mid, W, H - mid, { tr: c, br: c, bl: c }).box(0, low, W - s, H - low - b, { tr: ci, br: ci }, 0).box(0, Math.round(H * 0.74), s, H - b - Math.round(H * 0.74)));
    case '6': return make(W, (p) => ring(p).box(W - s, Math.round(H * 0.26), s, mid - Math.round(H * 0.26), {}, 0).box(s, mid, iw, b).box(W - s, mid, s, c, {}, 0).box(W - s, mid, s, c, { tr: c }));
    case '7': return make(W, (p) => p.box(0, 0, W, b).box(W - s, b, s, Math.round(H * 0.24)).slant(W - s, b + Math.round(H * 0.24), Math.round((W - s) * 0.35), H, s));
    case '8': return make(W, (p) => { ring(p).box(s, mid, iw, b); const n = Math.max(1, s >> 2); p.box(0, mid + (b >> 1), n, 1 + (b >> 2), {}, 0).box(W - n, mid + (b >> 1), n, 1 + (b >> 2), {}, 0); });
    case '9': return make(W, (p) => ring(p).box(0, low, s, Math.round(H * 0.74) - low, {}, 0).box(s, mid, iw, b).box(0, low - c, s, c, {}, 0).box(0, low - c, s, c, { bl: c }));
    case '.': return make(s, (p) => p.box(0, H - b, s, b));
    case ',': return make(s, (p) => p.box(0, H - b, s, b));
    case ':': return make(s, (p) => p.box(0, Math.round(H * 0.28), s, b).box(0, Math.round(H * 0.72), s, b));
    case '-': return make(Math.round(W * 0.6), (p) => p.box(0, mid, W, b));
    case '/': return make(W, (p) => p.slant(W - s, 0, 0, H, s));
    case "'": return make(s, (p) => p.box(0, 0, s, Math.round(H * 0.26)));
    case '+': return make(W, (p) => p.box(0, mid, W, b).box((W - s) >> 1, mid - iw, s, 2 * iw + b));
    case '?': return make(W, (p) => p.box(0, 0, W, low, { tl: c, tr: c, br: c }).box(0, b, W - s, mid - b, { tr: ci, br: ci }, 0).box(0, b, s, Math.round(H * 0.26) - b).box(0, mid, (W - s) >> 1, b, {}, 0).box((W - s) >> 1, mid, s, Math.round(H * 0.74) - mid).box((W - s) >> 1, H - b, s, b));
    case '&': return make(W + 1, (p) => p.box(0, 0, W - 1, low, all).box(s, b, iw - 1, mid - b, allIn, 0).box(0, low, W - 1, H - low, { bl: c, br: c }).box(s, low, iw - 1, H - low - b, { bl: ci, br: ci }, 0).box(W - s, low + 1, s + 1, b));
    default: return null;
  }
}
const PLATE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:-/'+?&";
const CUTS: Record<string, Cut> = {
  [FONT.head]: { h: 15, w: 9, s: 3, b: 2, c: 2, mid: 6, cut: 9, slit: 1, gap: 2 },
  [FONT.big]: { h: 24, w: 12, s: 4, b: 3, c: 3, mid: 10, cut: 14, slit: 2, gap: 2 },
  [FONT.title]: { h: 36, w: 14, s: 4, b: 4, c: 4, mid: 15, cut: 21, slit: 3, gap: 3 },
  [FONT.poster]: { h: 88, w: 39, s: 13, b: 12, c: 10, mid: 35, cut: 50, slit: 6, gap: 6 },
};

// ------------------------------------------------------------------ assembly
/** Closes up pairs such as "To" and "LT": letters whose facing edges never come near each other move one step in. */
function kernPairs(glyphs: Map<string, Glyph>, gap: number, max: number, skip: RegExp): Map<string, number> {
  const out = new Map<string, number>();
  const edges = new Map<string, { l: number[]; r: number[] }>();
  let rows = 0;
  for (const g of glyphs.values()) rows = Math.max(rows, g.top + g.h);
  for (const [ch, g] of glyphs) {
    const l = new Array<number>(rows).fill(99), r = new Array<number>(rows).fill(99);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.bits[y * g.w + x]) { const k = y + g.top; l[k] = Math.min(l[k], x); r[k] = Math.min(r[k], g.w - 1 - x); }
    // Neighbouring rows count too, so corners do not touch.
    const soften = (e: number[]) => e.map((v, i) => Math.min(v, e[i - 1] ?? 99, e[i + 1] ?? 99));
    edges.set(ch, { l: soften(l), r });
  }
  for (const [a, ea] of edges) for (const [b, eb] of edges) {
    if (skip.test(a) || skip.test(b)) continue;
    let near = 99;
    for (let i = 0; i < rows; i++) near = Math.min(near, ea.r[i] + eb.l[i]);
    const pull = Math.min(max, near >= 90 ? 0 : near);
    if (pull > 0) out.set(a + b, -pull);
  }
  void gap;
  return out;
}
function assemble(key: FontKey): Face {
  const glyphs = new Map<string, Glyph>();
  let size = 7, lineHeight = 11, gap = 1, space = 3;
  let slice: Face['slice'] = null, kern: Map<string, number>;
  if (key === FONT.text) {
    for (const ch in TEXT) glyphs.set(ch, readText(TEXT[ch]));
    kern = kernPairs(glyphs, gap, 1, /[0-9"'\-+=()[\]|_.:;,*#<>]/);
    // A full stop or comma tucks under these.
    for (const a of 'TVYFPr') for (const b of '.,') kern.set(a + b, -1);
  } else {
    const m = CUTS[key];
    for (const ch of PLATE_CHARS) { const g = plateGlyph(ch, m); if (g) glyphs.set(ch, g); }
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') glyphs.set(ch.toLowerCase(), glyphs.get(ch)!);
    size = m.h; lineHeight = m.h + Math.round(m.h * 0.35); gap = m.gap; space = Math.round(m.w * 0.55);
    slice = { y: m.cut, h: m.slit };
    kern = kernPairs(glyphs, gap, Math.round(m.s * 0.6), /[0-9.,:\-/'+?&]/);
  }
  // Pack into rows on one sheet.
  const W = key === FONT.poster ? 512 : 256;
  const cells = new Map<string, { x: number; y: number }>();
  let x = 1, y = 1, rowH = 0;
  for (const [ch, g] of glyphs) {
    if (x + g.w + 1 > W) { x = 1; y += rowH + 1; rowH = 0; }
    cells.set(ch, { x, y });
    x += g.w + 1; rowH = Math.max(rowH, g.h);
  }
  const sheet = document.createElement('canvas');
  sheet.width = W; sheet.height = y + rowH + 1;
  const ctx = sheet.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  for (const [ch, g] of glyphs) {
    const at = cells.get(ch)!;
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) if (g.bits[j * g.w + i]) ctx.fillRect(at.x + i, at.y + j, 1, 1);
  }
  return { key, size, lineHeight, gap, space, glyphs, kern, slice, cells, sheet };
}

const faces = new Map<FontKey, Face>();
/** Built on first use, so faces are ready even before `bakeFonts`. */
export function faceOf(key: FontKey): Face {
  let f = faces.get(key);
  if (!f) { f = assemble(key); faces.set(key, f); }
  return f;
}

/** Registers every face for `scene.add.bitmapText(x, y, FONT.text, '...')`. Safe to call more than once. */
export function bakeFonts(scene: Phaser.Scene): void {
  for (const key of Object.values(FONT)) {
    if (scene.cache.bitmapFont.exists(key) && scene.textures.exists(key)) continue;
    const f = faceOf(key);
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, f.sheet)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const sw = f.sheet.width, sh = f.sheet.height;
    const chars: Record<number, unknown> = {
      32: { x: 0, y: 0, width: 0, height: 0, centerX: 0, centerY: 0, xOffset: 0, yOffset: 0, xAdvance: f.space + f.gap, data: {}, kerning: {}, u0: 0, v0: 0, u1: 0, v1: 0 },
    };
    for (const [ch, g] of f.glyphs) {
      const { x, y } = f.cells.get(ch)!;
      const kerning: Record<number, number> = {};
      for (const first of f.glyphs.keys()) { const k = f.kern.get(first + ch); if (k) kerning[first.charCodeAt(0)] = k; }
      chars[ch.charCodeAt(0)] = {
        x, y, width: g.w, height: g.h, centerX: g.w >> 1, centerY: g.h >> 1, xOffset: 0, yOffset: g.top, xAdvance: g.w + f.gap,
        data: {}, kerning, u0: x / sw, v0: y / sh, u1: (x + g.w) / sw, v1: (y + g.h) / sh,
      };
    }
    scene.cache.bitmapFont.add(key, { data: { font: key, size: f.size, lineHeight: f.lineHeight, chars }, texture: key, frame: null });
  }
}
