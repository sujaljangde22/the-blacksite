// A 480x270 sheet of pixels that a screen draws on each frame. Everything lands on whole pixels in palette
// colours, fully on or fully off; the only soft edge available is a dither pattern.
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../core/types';
import { css, type ColorName } from '../art/palette';
import { faceOf, FONT, type FontKey } from './font';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Whether a pixel is on in a dither of `level` sixteenths. */
export const ditherOn = (x: number, y: number, level: number): boolean => BAYER[(y & 3) * 4 + (x & 3)] < level;

const patterns = new Map<string, CanvasPattern>();
function pattern(ctx: CanvasRenderingContext2D, color: ColorName, level: number): CanvasPattern {
  const id = `${color}${level}`;
  let p = patterns.get(id);
  if (!p) {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const g = c.getContext('2d')!;
    g.fillStyle = css(color);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (ditherOn(x, y, level)) g.fillRect(x, y, 1, 1);
    p = ctx.createPattern(c, 'repeat')!;
    patterns.set(id, p);
  }
  return p;
}
const inks = new Map<string, HTMLCanvasElement>();
function inked(font: FontKey, color: ColorName): HTMLCanvasElement {
  const id = font + color;
  let c = inks.get(id);
  if (!c) {
    const { sheet } = faceOf(font);
    c = document.createElement('canvas');
    c.width = sheet.width; c.height = sheet.height;
    const g = c.getContext('2d')!;
    g.drawImage(sheet, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = css(color);
    g.fillRect(0, 0, c.width, c.height);
    inks.set(id, c);
  }
  return c;
}

export interface TextOpts {
  font?: FontKey;
  align?: 'left' | 'center' | 'right';
  /** Extra pixels between letters. */
  track?: number;
  /** Dark edge all round, for lettering over the live picture. */
  edge?: ColorName;
  /** Draw only the first n characters. */
  upTo?: number;
}

// ------------------------------------------------------------------ measuring
export function textWidth(text: string, font: FontKey = FONT.text, track = 0): number {
  const f = faceOf(font);
  let w = 0, prev = '';
  for (const ch of text) {
    if (ch === ' ') { w += f.space + f.gap + track; prev = ''; continue; }
    const g = f.glyphs.get(ch) ?? f.glyphs.get('?')!;
    w += g.w + f.gap + track + (f.kern.get(prev + ch) ?? 0);
    prev = ch;
  }
  return Math.max(0, w - f.gap - track);
}
export function wrap(text: string, width: number, font: FontKey = FONT.text): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, font) > width) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}

const spare: HTMLCanvasElement[] = [];

export class Paint {
  ctx: CanvasRenderingContext2D;
  private tex: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;

  /** One sheet per scene; the texture is kept and reused when the scene opens again. */
  constructor(scene: Phaser.Scene, readonly w = VIEW_W, readonly h = VIEW_H) {
    const key = `ui-sheet-${scene.scene.key}`;
    this.tex = scene.textures.exists(key) ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture) : scene.textures.createCanvas(key, w, h)!;
    this.tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.ctx = this.tex.context;
    this.ctx.imageSmoothingEnabled = false;
    this.image = scene.add.image(0, 0, key).setOrigin(0, 0).setScrollFactor(0);
    this.clear(); this.commit();
  }
  clear(): this { this.ctx.clearRect(0, 0, this.w, this.h); return this; }
  commit(): void { this.tex.refresh(); }

  // ---------------------------------------------------------------- marks
  rect(x: number, y: number, w: number, h: number, c: ColorName): this {
    if (w > 0 && h > 0) { this.ctx.fillStyle = css(c); this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
    return this;
  }
  px(x: number, y: number, c: ColorName): this { return this.rect(x, y, 1, 1, c); }
  /** `level` sixteenths of the pixels, on a grid fixed to the screen. */
  dither(x: number, y: number, w: number, h: number, c: ColorName, level: number): this {
    const n = Math.round(level);
    if (n <= 0 || w <= 0 || h <= 0) return this;
    if (n >= 16) return this.rect(x, y, w, h, c);
    this.ctx.fillStyle = pattern(this.ctx, c, n);
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    return this;
  }
  frame(x: number, y: number, w: number, h: number, c: ColorName): this {
    return this.rect(x, y, w, 1, c).rect(x, y + h - 1, w, 1, c).rect(x, y + 1, 1, h - 2, c).rect(x + w - 1, y + 1, 1, h - 2, c);
  }
  /** Rectangle with its corners cut square by `k` pixels. */
  slab(x: number, y: number, w: number, h: number, c: ColorName, k = 1): this {
    for (let i = 0; i < k; i++) this.rect(x + k - i, y + i, w - 2 * (k - i), 1, c).rect(x + k - i, y + h - 1 - i, w - 2 * (k - i), 1, c);
    return this.rect(x, y + k, w, h - 2 * k, c);
  }
  /** Dotted rule, as on a form. */
  dots(x: number, y: number, w: number, c: ColorName, step = 3): this {
    const x0 = Math.ceil(x / step) * step;
    this.ctx.fillStyle = css(c);
    for (let i = x0; i < x + w; i += step) this.ctx.fillRect(i, Math.round(y), 1, 1);
    return this;
  }
  /** Straight line of single pixels. */
  line(x0: number, y0: number, x1: number, y1: number, c: ColorName): this {
    let x = Math.round(x0), y = Math.round(y0);
    const ex = Math.round(x1), ey = Math.round(y1);
    const dx = Math.abs(ex - x), dy = -Math.abs(ey - y), sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1;
    this.ctx.fillStyle = css(c);
    for (let err = dx + dy; ;) {
      this.ctx.fillRect(x, y, 1, 1);
      if (x === ex && y === ey) return this;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  }
  disc(cx: number, cy: number, r: number, c: ColorName): this {
    for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r + r * 0.6 - y * y)); if (w >= 0) this.rect(cx - w, cy + y, 2 * w + 1, 1, c); }
    return this;
  }
  /** Picture from rows of letters; each letter names a colour in `ink`, anything else is left clear. */
  art(x: number, y: number, rows: readonly string[], ink: Partial<Record<string, ColorName>>, flip = false): this {
    x = Math.round(x); y = Math.round(y);
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length;) {
        const ch = row[i], c = ink[ch];
        let n = 1;
        while (row[i + n] === ch) n++;
        if (c) this.rect(flip ? x + row.length - i - n : x + i, y + j, n, 1, c);
        i += n;
      }
    });
    return this;
  }

  // ---------------------------------------------------------------- lettering
  /** Returns the x just after the last letter. `y` is the top of the capitals. */
  text(x: number, y: number, text: string, c: ColorName, o: TextOpts = {}): number {
    const font = o.font ?? FONT.text, track = o.track ?? 0;
    const f = faceOf(font);
    x = Math.round(x); y = Math.round(y);
    if (o.align && o.align !== 'left') { const w = textWidth(text, font, track); x -= o.align === 'right' ? w : Math.floor(w / 2); }
    if (o.edge) {
      for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) this.text(x + dx, y + dy, text, o.edge, { font, track, upTo: o.upTo });
    }
    const sheet = inked(font, c);
    let prev = '', n = 0;
    for (const ch of text) {
      if (o.upTo !== undefined && n++ >= o.upTo) break;
      if (ch === ' ') { x += f.space + f.gap + track; prev = ''; continue; }
      const key = f.glyphs.has(ch) ? ch : '?';
      const g = f.glyphs.get(key)!, at = f.cells.get(key)!;
      x += f.kern.get(prev + ch) ?? 0;
      this.ctx.drawImage(sheet, at.x, at.y, g.w, g.h, x, y + g.top, g.w, g.h);
      x += g.w + f.gap + track;
      prev = ch;
    }
    return x - f.gap - track;
  }
  lines(x: number, y: number, rows: string[], c: ColorName, step = 11, o: TextOpts = {}): number {
    rows.forEach((r, i) => this.text(x, y + i * step, r, c, o));
    return y + rows.length * step;
  }

  // ---------------------------------------------------------------- effects
  /** Draws through a dither, so a group can come and go without any see-through colour. `level` 0..1. */
  dissolve(level: number, draw: () => void): this {
    if (level <= 0) return this;
    if (level >= 1) { draw(); return this; }
    const main = this.ctx;
    const c = spare.pop() ?? Object.assign(document.createElement('canvas'), { width: this.w, height: this.h });
    const g = c.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = false;
    this.ctx = g;
    draw();
    this.ctx = main;
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = pattern(g, 'white', Math.max(1, Math.min(15, Math.round(level * 16))));
    g.fillRect(0, 0, c.width, c.height);
    main.drawImage(c, 0, 0);
    spare.push(c);
    return this;
  }
  /** Paints once onto its own canvas, for scenery that never changes. Draw it back with `stamp`. */
  bake(w: number, h: number, draw: () => void): HTMLCanvasElement {
    const main = this.ctx, c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    this.ctx = c.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    draw();
    this.ctx = main;
    return c;
  }
  stamp(c: HTMLCanvasElement, x: number, y: number): this { this.ctx.drawImage(c, Math.round(x), Math.round(y)); return this; }
  /** Limits drawing to a rectangle. */
  clip(x: number, y: number, w: number, h: number, draw: () => void): this {
    this.ctx.save();
    this.ctx.beginPath(); this.ctx.rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); this.ctx.clip();
    draw();
    this.ctx.restore();
    return this;
  }
}

/** Repeatable noise 0..1 from whole numbers, for wear that stays put between frames. */
export function grain(x: number, y: number, seed = 0): number {
  let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
