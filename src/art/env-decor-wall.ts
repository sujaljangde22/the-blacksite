// Things that hang on wall faces.
import { Px, bayer, hash, noise, type C } from './env-px';
import { IRON, lines, panel, sprite } from './env-kit';
import type { RoomId } from '../core/types';
import { placed, type AddDecor } from './decor';

function wallScreens(p: Px, f: number): void {
  const on = f >= 0;
  const mon = (x: number, y: number, w: number, h: number, k: number): void => {
    p.rect(x, y, w, h, 'iron1').hl(x, y, w, 'iron3').vl(x, y, h, 'iron2').hl(x, y + h, w, 'black').rect(x + 1, y + 1, w - 2, h - 2, on && k !== 9 ? 'teal0' : 'black');
    const X = x + 2, Y = y + 2, W = w - 4, H = h - 4;
    if (!on || k === 9) { p.line(X, Y + 3, X + 3, Y, 'navy').line(X, Y + 5, X + 5, Y, 'coal'); return; }
    if (k === 0) { // floor plan with a moving dot
      p.frame(X, Y, W, H, 'teal1').vl(X + 6, Y, H, 'teal1').hl(X, Y + 5, 7, 'teal1').vl(X + 12, Y, 5, 'teal1').set(X + 2 + f, Y + 7, 'glow').set(X + 14, Y + 3, 'cyan').set(X + 9, Y + 6, 'cyan');
    } else if (k === 1) { // corridor camera
      p.line(X, Y, X + (W >> 1) - 2, Y + (H >> 1) - 1, 'teal1').line(X + W - 1, Y, X + (W >> 1) + 1, Y + (H >> 1) - 1, 'teal1').line(X, Y + H - 1, X + (W >> 1) - 2, Y + (H >> 1) + 1, 'teal1').line(X + W - 1, Y + H - 1, X + (W >> 1) + 1, Y + (H >> 1) + 1, 'teal1').rect(X + (W >> 1) - 1, Y + (H >> 1) - 1, 2, 3, 'cyan');
      p.hl(X, Y + ((f * 2) % H), W, 'cyan');
    } else for (let j = 0; j < H; j += 2) p.hl(X, Y + j, 2 + Math.floor(hash(j, (f >> 1) + k, 5) * (W - 2)), j === 0 ? 'glow' : 'cyan');
  };
  mon(1, 3, 22, 14, 0); mon(24, 3, 11, 9, 1); mon(36, 3, 11, 9, 2); mon(24, 13, 11, 9, 3); mon(36, 13, 11, 9, 9); mon(1, 18, 11, 8, 4);
  p.vl(6, 0, 3, 'iron0').vl(29, 0, 3, 'iron0').vl(41, 0, 3, 'iron0').line(13, 22, 22, 25, 'iron0').line(22, 25, 24, 22, 'iron0').rect(14, 20, 8, 3, 'iron1').hl(14, 20, 8, 'iron3').set(20, 21, on ? 'glow' : 'iron0');
}
function wallPipes(p: Px, v: number): void {
  const h = (x: number, w: number, y: number, r: C[]): void => { r.forEach((c, i) => p.hl(x, y + i, w, c)); p.hl(x, y + r.length, w, 'black'); };
  const u = (x: number, y: number, n: number, r: C[]): void => { r.forEach((c, i) => p.vl(x + i, y, n, c)); p.vl(x + r.length, y, n, 'black'); };
  const flange = (x: number, y: number, w: number, k: number): void => { p.rect(x, y, w, k, 'iron2').hl(x, y, w, 'bone').vl(x, y, k, 'iron3').hl(x, y + k - 1, w, 'iron0').vl(x + w - 1, y + 1, k - 1, 'iron0'); };
  h(0, 48, 4, ['steel', 'mist', 'haze', 'haze', 'slate']);
  if (v === 0) { h(0, 26, 13, ['amber0', 'skin2', 'amber1', 'amber0']); u(26, 13, 19, ['amber0', 'skin2', 'amber1', 'amber0']); u(36, 8, 24, ['iron1', 'bone', 'iron3', 'iron1']); flange(24, 11, 8, 8); flange(34, 18, 8, 4); flange(10, 11, 4, 8); }
  else { h(12, 36, 14, ['iron1', 'bone', 'iron3', 'iron1']); u(9, 14, 18, ['iron1', 'bone', 'iron3', 'iron1']); u(20, 8, 24, ['steel', 'mist', 'haze', 'slate']); flange(7, 12, 8, 8); flange(18, 21, 8, 4); flange(38, 12, 4, 8); p.oval(28, 17, 9, 9, 'red1').oval(30, 19, 5, 5, 'iron0').hl(28, 21, 9, 'red1').vl(32, 17, 9, 'red1').hl(30, 17, 5, 'skin1').rect(31, 20, 3, 3, 'iron3'); }
  flange(4, 2, 4, 9); flange(42, 2, 4, 9);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 48; x++) if (p.has(x, y) && noise(x, y, 4, 35 + v) > 0.82) p.set(x, y, bayer(x, y, 9) ? 'amber0' : 'amber1');
}
function wallVent(p: Px): void {
  p.rect(1, 2, 14, 11, 'iron2').frame(1, 2, 14, 11, 'iron3').hl(1, 2, 14, 'bone').hl(1, 13, 14, 'black').vl(14, 3, 10, 'iron1');
  for (let y = 4; y < 12; y += 2) p.hl(3, y, 10, 'black').hl(3, y + 1, 10, 'iron1');
  p.dots('iron0', 2, 3, 13, 3, 2, 11, 13, 11).line(9, 14, 9, 15, 'iron2');
}
type Look = 'exit' | 'danger' | 'clinic' | 'stencil' | 'panel' | 'steel' | 'concrete';
/** plate, lettering, lit upper edge, shaded lower edge */
const SIGN: Record<Look, readonly [C, C, C, C]> = {
  exit: ['teal0', 'bone', 'teal1', 'black'], danger: ['red1', 'bone', 'skin1', 'red0'], clinic: ['bone', 'teal0', 'bone', 'iron2'],
  stencil: ['coal', 'bone', 'iron2', 'black'], panel: ['navy', 'mist', 'steel', 'black'], steel: ['iron1', 'bone', 'iron3', 'iron0'], concrete: ['iron1', 'bone', 'iron2', 'iron0'],
};
/** A plate with up to seven letters. An arrow takes the room of two of them. */
function wallSign(p: Px, look: Look, word: string, arrow: -1 | 0 | 1 = 0): void {
  const [bg, fg, hi, lo] = SIGN[look], tw = word.length * 4 - 1, w = Math.min(30, tw + (arrow ? 11 : 8)), x = (32 - w) >> 1, tx = arrow < 0 ? x + 9 : arrow ? x + 2 : x + ((w - tw) >> 1);
  p.rect(x, 3, w, 10, bg).hl(x, 3, w, hi).vl(x + w - 1, 4, 9, lo).hl(x, 12, w, lo).hl(x, 13, w, 'black').text(tx, 6, word, fg);
  if (arrow) { const t = arrow < 0 ? x + 2 : x + w - 3; p.hl(arrow < 0 ? t : t - 4, 8, 5, fg).dots(fg, t - arrow, 7, t - arrow, 9, t - arrow * 2, 6, t - arrow * 2, 10); }
  else p.dots(lo, x + 1, 4, x + w - 3, 4, x + 1, 11, x + w - 3, 11);
}
function poster(p: Px, v: number): void {
  p.rect(2, 1, 12, 14, 'bone').vl(13, 2, 13, 'iron3').hl(2, 15, 12, 'iron1').set(2, 14, null).set(13, 1, null);
  if (v === 0) { p.rect(3, 2, 10, 7, 'teal1').oval(6, 3, 4, 4, 'bone').rect(5, 7, 6, 2, 'bone'); lines(p, 4, 10, 8, 2, 'iron2'); } // wash your hands
  else if (v === 1) { p.rect(3, 2, 10, 9, 'slate').art(4, 3, ['..kkk...', '.kwkwk..', 'kkkkkk..', '..kkkkk.', '...kkk..', '..k.k.k.'], { k: 'mist', w: 'black' }); p.hl(4, 12, 8, 'red1').hl(5, 13, 5, 'iron2'); }
  else if (v === 2) { p.rect(3, 2, 10, 5, 'moss1').line(3, 6, 7, 3, 'moss2').line(7, 3, 12, 6, 'moss2').hl(3, 6, 10, 'moss0').set(10, 3, 'bone'); lines(p, 4, 8, 7, 3, 'iron3', 2); p.line(13, 14, 10, 15, 'iron3'); }
  else { p.hl(3, 2, 10, 'red1').hl(3, 3, 10, 'red1'); lines(p, 4, 5, 8, 4, 'iron2', 3); p.rect(9, 11, 3, 3, 'red1').set(10, 12, 'bone'); }
  p.dots('iron1', 7, 1);
}
function clock(p: Px, f: number): void {
  p.oval(2, 2, 12, 12, 'iron1').oval(2, 1, 12, 12, 'iron3').oval(3, 2, 10, 10, 'bone').dots('iron2', 8, 3, 7, 3, 4, 7, 11, 7, 7, 10, 8, 10).line(7, 7, 5, 5, 'black').line(7, 7, 10, 5, 'iron0').set(7, 7, 'red1');
  if (f) p.set(8, 9, 'red1').set(8, 8, 'red1'); else p.set(7, 9, 'red1').set(7, 8, 'red1');
}
/** A square panel meter, so it is never taken for a clock. */
function wallGauge(p: Px, v: number): void {
  p.rect(6, 13, 4, 3, 'iron1').vl(6, 13, 3, 'iron3').rect(1, 1, 14, 12, 'iron2').hl(1, 1, 14, 'bone').vl(1, 1, 12, 'iron3').hl(1, 12, 14, 'iron0').vl(14, 2, 11, 'iron0').hl(1, 13, 14, 'black');
  p.rect(3, 3, 10, 7, 'bone').hl(3, 3, 10, 'iron3').dots('iron2', 4, 6, 5, 5, 7, 4, 9, 4).dots('red1', 10, 5, 11, 5, 11, 6).line(8, 9, v ? 10 : 5, v ? 6 : 6, 'black').hl(7, 9, 3, 'iron1');
  p.dots('iron0', 3, 11, 12, 11).hl(6, 11, 4, 'iron1');
}
function wallCable(p: Px, v: number): void {
  const sagging = (x0: number, y0: number, x1: number, y1: number, drop: number, c: C, d: C): void => {
    for (let x = x0; x <= x1; x++) { const t = (x - x0) / (x1 - x0), y = Math.round(y0 + (y1 - y0) * t + 4 * drop * t * (1 - t)); p.set(x, y + 1, 'black').set(x, y, x % 7 === 3 ? d : c); }
  };
  sagging(0, 3, 31, 5, 6, 'iron2', 'iron3'); sagging(0, 5, 31, 4, 10, 'iron1', 'iron2'); sagging(0, 7, 31, 8, 13, 'teal0', 'teal1');
  if (v) { p.line(19, 14, 21, 27, 'iron2').line(20, 14, 22, 27, 'black').dots('skin2', 20, 28, 22, 28, 21, 29); }
  for (const x of [1, 30]) p.rect(x - 1, 1, 3, 9, 'iron2').vl(x - 1, 1, 9, 'iron3').hl(x - 1, 10, 3, 'black').dots('black', x, 2, x, 8);
}
/** kind: 0 dark room beyond, 1 shuttered, 2 the lift lobby's light shaft. */
function window3(p: Px, kind: number): void {
  p.rect(0, 2, 48, 26, 'iron2').hl(0, 2, 48, 'bone').vl(0, 2, 26, 'iron3').vl(47, 3, 25, 'iron0').hl(0, 27, 48, 'iron3').hl(0, 28, 48, 'iron0').rect(2, 4, 44, 22, 'black');
  if (kind === 2) { // daylight falling down a deep concrete shaft
    p.rect(3, 5, 42, 20, 'mist').rect(3, 5, 42, 7, 'frost').hl(3, 5, 42, 'bone');
    for (let y = 11; y < 15; y++) p.dither(3, y, 42, 1, 'frost', 14 - (y - 10) * 3);
    for (let y = 16; y < 25; y++) p.dither(3, y, 42, 1, 'haze', (y - 15) * 2);
    for (const x of [9, 27, 38]) p.vl(x, 5, 20, 'haze').vl(x + 1, 5, 20, 'bone'); p.hl(3, 13, 42, 'haze').hl(3, 21, 42, 'steel');
    p.line(33, 5, 31, 24, 'steel').line(34, 5, 32, 24, 'steel'); for (let y = 7; y < 24; y += 3) p.hl(31, y, 4, 'steel');
  } else if (kind === 1) for (let y = 4; y < 25; y += 3) p.hl(2, y, 44, 'haze').hl(2, y + 1, 44, 'steel').hl(2, y + 2, 44, 'navy');
  else {
    p.rect(3, 5, 42, 20, 'coal').rect(3, 18, 42, 7, 'black').rect(6, 13, 9, 6, 'black').rect(8, 10, 5, 4, 'black').rect(24, 8, 6, 11, 'black').rect(33, 14, 10, 5, 'black').vl(20, 5, 14, 'black').hl(3, 18, 42, 'navy');
    for (const o of [6, 9, 27]) p.line(o + 3, 24, o + 21, 6, o === 9 ? 'navy' : 'slate');
    p.line(37, 24, 44, 17, 'slate').line(38, 24, 44, 18, 'navy');
  }
  for (const x of [16, 31]) p.rect(x, 4, 2, 22, 'iron2').vl(x, 4, 22, 'iron3').vl(x + 2, 5, 20, 'black');
  if (kind === 0) p.art(34, 6, ['..m....', 'm..m.m.', '.m.mm..', '..mm.m.', '.m..m..'], { m: 'haze' });
}
function fuseBox(p: Px, v: number): void {
  panel(p, 2, 1, 12, 13, IRON); p.hl(2, 14, 12, 'black');
  if (v) { p.rect(3, 3, 7, 9, 'black'); for (let i = 0; i < 3; i++) p.vl(4 + i * 2, 4, 3, 'bone').vl(4 + i * 2, 8, 3, i === 1 ? 'red1' : 'iron3'); p.rect(10, 1, 4, 13, 'iron3').vl(10, 1, 13, 'iron0').vl(13, 2, 12, 'iron1'); }
  else { p.art(6, 3, ['..kk', '.kk.', 'kkkk', '.kk.', 'kk..'], { k: 'amber1' }).rect(5, 9, 6, 2, 'iron3').hl(5, 11, 6, 'iron1').vl(12, 6, 3, 'iron0'); }
  p.vl(7, 0, 1, 'iron3').vl(8, 0, 1, 'iron1').vl(5, 15, 1, 'iron1');
}

export function wallDecor(add: AddDecor): void {
  add('wallScreens', sprite(48, 28, (p) => wallScreens(p, -1), false), { on: [0, 1, 2, 3, 4, 5].map((f) => sprite(48, 28, (p) => wallScreens(p, f), false)), fps: 2 });
  for (const v of [0, 1]) add('wallPipes', sprite(48, 32, (p) => wallPipes(p, v), false));
  add('wallVent', sprite(16, 16, wallVent, false));
  const sign = (look: Look, word: string, arrow: -1 | 0 | 1 = 0): Px => sprite(32, 15, (p) => wallSign(p, look, word, arrow), false);
  add('wallSign', sign('steel', 'LEVEL 4'));
  const signs: [RoomId, Px, [number, number, Px][]][] = [
    ['lab', sign('clinic', 'QUIET'), [[13, 5, sign('exit', 'EXIT', -1)], [21, 5, sign('clinic', 'LEVEL 4')], [6, 21, sign('clinic', 'BEDS')], [50, 10, sign('clinic', 'STORE', 1)]]],
    ['storage', sign('stencil', 'NO FIRE'), [[9, 20, sign('stencil', 'GOODS')], [15, 14, sign('stencil', 'RETURNS')], [23, 18, sign('stencil', 'AISLE 3')]]],
    ['security', sign('panel', 'STAFF'), [[15, 8, sign('danger', 'CAGE')], [26, 8, sign('panel', 'CTRL', 1)], [39, 5, sign('panel', 'STAFF')]]],
    ['reactor', sign('steel', 'EARS ON'), [[5, 11, sign('steel', 'AIRLOCK')], [27, 2, sign('danger', 'DANGER')]]],
    ['lift', sign('concrete', 'MUSTER'), [[24, 4, sign('exit', 'EXIT', 1)], [20, 17, sign('concrete', 'PASSES')], [5, 13, sign('concrete', 'MUSTER')]]],
  ];
  for (const [only, rest, at] of signs) for (const px of placed('wallSign', rest, at)) add('wallSign', px, { only });
  for (const v of [0, 1, 2, 3]) add('poster', sprite(16, 16, (p) => poster(p, v), false));
  add('clock', sprite(16, 16, (p) => clock(p, 0), false), { on: [0, 1].map((f) => sprite(16, 16, (p) => clock(p, f), false)), fps: 1 });
  for (const v of [0, 1]) add('wallGauge', sprite(16, 16, (p) => wallGauge(p, v), false));
  for (const v of [0, 1]) add('wallCable', sprite(32, 32, (p) => wallCable(p, v), false));
  for (const v of [0, 1]) add('window', sprite(48, 30, (p) => window3(p, v), false));
  add('window', sprite(48, 30, (p) => window3(p, 2), false), { only: 'lift' });
  for (const v of [0, 1]) add('fuseBox', sprite(16, 16, (p) => fuseBox(p, v), false));
}
