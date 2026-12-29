// Desks, chairs, shelves and the flat clutter that lies around on floors.
import { Px, bayer, hash, noise, type C } from './env-px';
import { CARD, STEEL, WOOD, box, lines, panel, screen, sprite } from './env-kit';
import { placed, type AddDecor } from './decor';

function deskBody(p: Px, y: number): void {
  box(p, 1, y, 32, 10, 13, WOOD);
  p.hl(2, y + 3, 30, 'amber1').hl(6, y + 7, 22, 'amber1').hl(1, y + 9, 32, 'skin2').hl(1, y + 10, 32, 'amber0');
  p.rect(12, y + 11, 11, 12, 'black').vl(12, y + 11, 12, 'amber0');
  for (const d of [0, 1]) { panel(p, 2, y + 12 + d * 5, 10, 5, WOOD); p.hl(5, y + 14 + d * 5, 4, 'iron3'); }
  panel(p, 23, y + 12, 9, 10, WOOD); p.vl(24, y + 15, 4, 'iron3');
}
const paper = (p: Px, x: number, y: number, s: number): void => { p.rect(x, y, 6, 5, 'bone').vl(x + 5, y, 5, 'iron3').hl(x, y + 4, 6, 'iron3'); lines(p, x + 1, y + 1, 4, 2, 'iron2', s); };
const mug = (p: Px, x: number, y: number, c: C): void => { p.rect(x, y, 3, 4, c).hl(x, y, 3, 'iron0').set(x + 3, y + 1, c).set(x + 3, y + 2, c).vl(x + 2, y + 1, 3, 'iron1'); };

function desk(p: Px, v: number): void {
  deskBody(p, 12);
  if (v === 0) { // lamp, folders
    p.line(27, 16, 24, 9, 'iron2').line(24, 9, 19, 6, 'iron3').rect(15, 5, 6, 3, 'moss1').hl(15, 5, 6, 'moss2').hl(14, 8, 8, 'moss0').rect(25, 16, 5, 2, 'iron1').hl(25, 16, 5, 'iron3');
    p.rect(4, 14, 8, 5, 'skin2').hl(4, 14, 8, 'bone').hl(4, 19, 8, 'amber0').rect(5, 12, 8, 5, 'bone').hl(5, 17, 8, 'iron3'); paper(p, 14, 14, 2);
  } else if (v === 1) { // swept, one drawer pulled open
    paper(p, 5, 13, 1); paper(p, 9, 15, 4); mug(p, 26, 12, 'mist'); p.line(18, 18, 23, 15, 'teal1').set(23, 15, 'iron0');
    p.rect(2, 26, 10, 7, 'amber1').hl(2, 26, 10, 'skin2').rect(3, 27, 8, 2, 'black').hl(4, 26, 5, 'bone').vl(11, 27, 6, 'amber0').hl(5, 31, 4, 'iron3').hl(2, 32, 10, 'amber0');
  } else { // stacked boxes of files
    box(p, 4, 4, 12, 4, 9, CARD); p.rect(7, 10, 6, 3, 'bone').hl(8, 11, 4, 'iron2'); mug(p, 19, 13, 'red1'); paper(p, 24, 14, 3);
  }
}
function deskPc(p: Px, v: number, f: number): void {
  deskBody(p, 14);
  const on = f >= 0, x = v ? 15 : 6;
  p.rect(x + 3, 14, 8, 3, 'iron1').hl(x + 2, 16, 10, 'iron2');
  p.rect(x, 1, 14, 13, 'iron3').hl(x, 1, 14, 'bone').vl(x, 1, 13, 'bone').vl(x + 13, 2, 12, 'iron1').hl(x + 1, 13, 12, 'iron1');
  screen(p, x + 2, 3, 10, 7, on);
  p.set(x + 11, 12, on ? 'glow' : 'iron0').hl(x + 2, 12, 4, 'iron1');
  if (on) for (let j = 0; j < 3; j++) p.hl(x + 3, 4 + j * 2, 3 + ((j * 5 + f + v) % 5), j === (f % 3) ? 'glow' : 'cyan');
  p.rect(x, 18, 13, 4, 'iron2').hl(x, 18, 13, 'bone').hl(x + 1, 19, 11, 'iron1').hl(x + 1, 21, 11, 'iron3').vl(x + 12, 19, 3, 'iron1');
  if (v) { paper(p, 4, 16, 2); mug(p, 11, 15, 'bone'); } else { paper(p, 24, 16, 1); p.rect(21, 18, 2, 3, 'iron3'); mug(p, 28, 13, 'moss1'); }
}
function chair(p: Px, v: number): void {
  if (v === 2) { // tipped over
    p.rect(3, 9, 10, 7, 'slate').hl(3, 9, 10, 'steel').vl(12, 9, 7, 'navy').rect(1, 14, 7, 5, 'steel').hl(1, 14, 7, 'haze').hl(1, 18, 7, 'navy');
    p.hl(12, 12, 4, 'iron3').line(15, 12, 17, 8, 'iron2').line(15, 12, 17, 16, 'iron2').rect(16, 6, 2, 2, 'iron0').rect(17, 16, 2, 2, 'iron0');
    return;
  }
  p.line(8, 20, 3, 23, 'iron1').line(9, 20, 14, 23, 'iron1').line(8, 20, 8, 24, 'iron2').dots('iron0', 2, 23, 3, 24, 14, 23, 13, 24, 8, 24).vl(8, 16, 5, 'iron3').vl(9, 16, 5, 'iron1');
  if (v === 0) { // facing away from us
    p.oval(3, 10, 12, 6, 'steel').rect(3, 12, 12, 4, 'slate').hl(4, 11, 9, 'haze').hl(3, 16, 12, 'navy');
    p.rect(4, 2, 10, 10, 'slate').hl(4, 1, 10, 'haze').vl(3, 2, 9, 'steel').vl(14, 2, 9, 'navy').hl(4, 11, 10, 'navy').vl(8, 4, 6, 'steel').hl(6, 7, 6, 'navy');
  } else { // facing us
    p.rect(4, 2, 10, 10, 'steel').hl(4, 1, 10, 'haze').vl(3, 2, 9, 'haze').vl(14, 2, 9, 'navy').hl(5, 4, 8, 'haze').hl(5, 8, 8, 'slate');
    p.rect(3, 11, 12, 6, 'steel').hl(3, 11, 12, 'mist').hl(3, 15, 12, 'slate').hl(3, 16, 12, 'navy').vl(1, 9, 5, 'iron1').vl(16, 9, 5, 'iron1').hl(1, 9, 2, 'iron3').hl(15, 9, 2, 'iron3');
  }
}
function fileCabinet(p: Px, v: number): void {
  box(p, 1, 1, 15, 5, 28, STEEL);
  for (let d = 0; d < 3; d++) { panel(p, 2, 7 + d * 9, 13, 8, STEEL); p.rect(6, 9 + d * 9, 5, 2, 'bone').hl(6, 12 + d * 9, 5, 'slate').hl(6, 13 + d * 9, 5, 'frost'); }
  if (v === 1) { // middle drawer left out
    p.rect(1, 15, 15, 5, 'slate').hl(1, 15, 15, 'mist').hl(2, 16, 13, 'bone').hl(3, 17, 11, 'skin2').hl(2, 18, 13, 'bone').dots('iron2', 5, 16, 9, 18, 12, 16);
    p.rect(1, 20, 15, 8, 'haze').hl(1, 20, 15, 'frost').vl(15, 20, 8, 'steel').hl(1, 27, 15, 'slate').rect(6, 22, 5, 2, 'bone').hl(6, 25, 5, 'slate').hl(2, 28, 13, 'navy').hl(2, 29, 13, 'slate');
  } else if (v === 2) p.rect(3, 0, 9, 4, 'skin2').hl(3, 0, 9, 'bone').hl(3, 3, 9, 'amber0');
  p.hl(1, 33, 15, 'slate');
}
function bookshelf(p: Px, v: number): void {
  box(p, 1, 1, 32, 4, 36, WOOD);
  const spines: C[] = ['moss1', 'steel', 'red1', 'iron3', 'teal1', 'haze', 'skin2', 'moss2', 'slate', 'bone'];
  for (let s = 0; s < 3; s++) {
    const y = 7 + s * 11;
    p.rect(3, y, 28, 9, 'black').hl(3, y + 9, 28, 'skin2').hl(3, y + 10, 28, 'amber0');
    for (let x = 4, i = 0; x < 30; i++) {
      const h = hash(i, s, 40 + v), w = 2 + (h > 0.5 ? 1 : 0);
      if (h < 0.1) { x += 3; continue; }
      if (x + w > 31) break;
      if (h > 0.93) { p.rect(x, y + 6, 5, 2, 'bone').hl(x, y + 7, 5, 'iron3').hl(x, y + 5, 5, 'steel').hl(x, y + 8, 5, 'red1'); x += 6; continue; }
      const c = spines[Math.floor(hash(i, s, 41 + v) * spines.length)], tall = 6 + Math.floor(hash(i, s, 42 + v) * 3);
      p.rect(x, y + 9 - tall, w, tall, c).vl(x + w - 1, y + 9 - tall, tall, 'iron0').hl(x, y + 11 - tall, w - 1, 'bone');
      x += w;
    }
  }
  p.vl(1, 5, 36, 'skin2').hl(1, 40, 32, 'amber0');
}
function plant(p: Px, v: number): void {
  p.rect(5, 18, 9, 8, 'iron2').hl(4, 17, 11, 'bone').hl(4, 18, 11, 'iron3').vl(5, 19, 7, 'iron3').vl(13, 19, 7, 'iron1').hl(6, 26, 7, 'iron1').hl(5, 16, 9, 'amber0');
  if (v === 0) { // long dead
    p.line(9, 16, 7, 6, 'amber1').line(9, 14, 13, 7, 'amber0').line(8, 12, 3, 9, 'amber1').line(3, 9, 2, 13, 'skin1').line(13, 7, 16, 10, 'skin1').line(7, 6, 4, 3, 'skin1').line(7, 6, 10, 2, 'amber1');
    p.rect(15, 11, 2, 2, 'amber1').rect(1, 13, 2, 3, 'amber1').rect(10, 1, 3, 2, 'skin1').rect(3, 25, 3, 2, 'amber1').set(16, 26, 'skin1');
  } else {
    p.line(9, 16, 9, 5, 'moss0');
    p.art(1, 0, ['.....gg....g....', '.gg..gGg..gGg...', 'gGGg..Gg.gGd....', '.dGGg.Gg.Gd.gg..', '..dGG.GGGdgGGGg.', '....dG.GG.GGd.d.', '..gg.dGGGGd.....', '.gGGG.dGGd.ggg..', 'gGd.dG.GG.GGGGg.', 'gd...dGGGGd..dG.', '......dGGd....d.', '.....ggGGgg.....', '....gGd..dGg....', '....d......d....'], { g: 'moss2', G: 'moss1', d: 'moss0' });
  }
}

// ------------------------------------------------------------------ flat things

/** One page lying on the floor, leaning by `lean` pixels from its top edge to its bottom edge. */
function sheet(p: Px, x: number, y: number, lean: number, clean: boolean): void {
  for (let j = 0; j < 8; j++) {
    const o = x + Math.round((lean * j) / 7), text = j > 1 && j < 7 && j % 2 === 0;
    p.hl(o, y + j, 6, j === 0 || clean ? 'bone' : 'iron3').set(o + 5, y + j, 'iron2');
    if (text) p.hl(o + 1, y + j, 2 + ((j + x) % 3), clean ? 'iron3' : 'iron2');
  }
  p.hl(x + lean, y + 8, 6, 'iron0');
}
function papers(p: Px, v: number): void {
  if (v === 0) { sheet(p, 2, 1, -2, false); sheet(p, 7, 6, 3, true); }
  else if (v === 1) { sheet(p, 5, 3, 0, false); sheet(p, 7, 5, 2, true); }
  else { p.rect(2, 4, 9, 9, 'skin2').hl(2, 4, 9, 'bone').hl(2, 13, 9, 'amber0').vl(10, 5, 8, 'skin1').rect(3, 3, 4, 1, 'skin2'); sheet(p, 7, 6, 2, true); }
}
/** An irregular pool. fn picks the colour from how deep inside the edge a pixel is. */
function pool(p: Px, seed: number, squash: number, fn: (e: number, x: number, y: number) => C | null): void {
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const u = (x - p.w / 2 + 0.5) / (p.w / 2), v = (y - p.h / 2 + 0.5) / (p.h / 2 * squash);
    const e = 1 - Math.hypot(u, v) + (noise(x, y, 6, seed) - 0.5) * 0.8 - 0.12;
    if (e > 0) { const c = fn(e, x, y); if (c) p.set(x, y, c); }
  }
}
/** A round spill. The outline only wavers gently, so it never grows limbs and starts to look like an animal. */
function spill(p: Px, cx: number, cy: number, rx: number, ry: number, seed: number, fn: (e: number, x: number, y: number) => C | null): void {
  const k = (i: number): number => hash(i, 5, seed) * Math.PI * 2;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const u = (x - cx) / rx, v = (y - cy) / ry, a = Math.atan2(v, u);
    const e = 1 - Math.hypot(u, v) / (1 + 0.09 * Math.sin(2 * a + k(1)) + 0.06 * Math.sin(3 * a + k(2)) + 0.03 * Math.sin(7 * a + k(3)));
    if (e > 0) { const c = fn(e, x, y); if (c) p.set(x, y, c); }
  }
}
/** Old spills, long dry: blood, oil, rust water. They darken the floor rather than colour it. */
function stain(p: Px, v: number): void {
  const c: C = v === 0 ? 'red0' : v === 1 ? 'coal' : 'amber0', mid = v === 1 ? 11 : 8;
  // Two overlapping pools, edges dried a little heavier than the middle, worn away in patches.
  const dry = (e: number, x: number, y: number): C | null => (noise(x, y, 5, 63 + v) > 0.74 ? (bayer(x, y, 4) ? c : null) : bayer(x, y, e < 0.14 ? 12 : mid) ? c : null);
  spill(p, 12, 14, 9, 6, 60 + v, dry);
  spill(p, 19, 18, 9, 6, 70 + v, (e, x, y) => (p.has(x, y) ? null : dry(e, x, y)));
  for (let i = 0; i < 9; i++) p.set(3 + Math.floor(hash(i, 1, 66 + v) * 26), 6 + Math.floor(hash(i, 2, 66 + v) * 20), c);
}
function puddle(p: Px, v: number): void {
  pool(p, 70 + v, 1, (e, x, y) => (e > 0.08 ? (y < 6 && e > 0.2 && (x + y * 2) % 13 < 5 ? 'steel' : 'navy') : 'slate'));
  p.hl(9 + v * 3, 4, 7, 'mist').hl(7 + v * 3, 5, 4, 'haze').hl(19, 8, 4, 'haze').hl(21, 9, 5, 'steel').set(18 + v * 3, 4, 'frost');
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.has(x, y) && !p.has(x, y + 1) && bayer(x, y, 9)) p.set(x, y, 'haze');
}
function cables(p: Px, v: number): void {
  const run = (pts: number[], c: C, d: C): void => {
    for (let i = 0; i + 3 < pts.length; i += 2) p.line(pts[i], pts[i + 1] + 1, pts[i + 2], pts[i + 3] + 1, 'black');
    for (let i = 0; i + 3 < pts.length; i += 2) p.line(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], (i >> 1) % 3 === 1 ? d : c);
  };
  if (v === 0) { run([0, 6, 6, 6, 11, 10, 17, 11, 23, 7, 31, 7], 'iron2', 'iron1'); run([0, 8, 7, 9, 12, 5, 19, 4, 25, 9, 31, 9], 'teal1', 'teal0'); run([0, 10, 9, 12, 20, 8, 31, 11], 'iron3', 'iron2'); }
  else if (v === 1) { run([3, 13, 6, 6, 12, 3, 18, 4, 20, 9, 15, 12, 10, 10, 11, 6, 17, 6, 26, 10, 31, 8], 'iron2', 'iron1'); p.rect(1, 12, 4, 3, 'iron1').hl(1, 12, 4, 'iron3'); }
  else { run([0, 8, 10, 7, 14, 4, 17, 5], 'amber1', 'amber0'); run([31, 9, 24, 10, 20, 7], 'amber1', 'amber0'); p.dots('skin2', 18, 5, 18, 6, 19, 7, 19, 8).dots('iron3', 18, 4, 19, 9); }
}
const PAINTED = (p: Px, seed: number): void => { for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.has(x, y) && (noise(x, y, 4, seed) > 0.72 || hash(x, y, seed) < 0.06)) p.set(x, y, null); };
/** A painted arrow, worn at the edges but never so far that it stops pointing. */
function floorArrow(p: Px, v: number, up = false, c: C = 'mist'): void {
  const dot = (x: number, y: number): void => { if (noise(x, y, 3, 81 + v) < 0.84) p.set(up ? 15 - y : x, up ? 15 - x : y, c); };
  for (let x = 1; x < 9; x++) for (let y = 6; y < 10; y++) dot(x, y);
  for (let i = 0; i < 6; i++) for (let y = 2 + i; y < 14 - i; y++) dot(9 + i, y);
}
function floorStripe(p: Px, v: number): void {
  for (let y = 4; y < 12; y++) for (let x = 0; x < 32; x++) p.set(x, y, (x + y) % 8 < 4 ? (y < 6 ? 'skin2' : 'amber1') : 'iron0');
  PAINTED(p, 91 + v);
}
function drain(p: Px): void {
  p.rect(1, 1, 14, 14, 'iron2').hl(1, 1, 14, 'iron3').vl(1, 1, 14, 'iron3').hl(1, 14, 14, 'iron0').vl(14, 1, 14, 'iron0').rect(3, 3, 10, 10, 'ink');
  for (let x = 4; x < 13; x += 3) p.vl(x, 3, 10, 'iron2').vl(x + 1, 3, 10, 'iron0');
  p.hl(3, 7, 10, 'iron2').dots('iron0', 2, 2, 13, 2, 2, 13, 13, 13).dither(0, 13, 16, 3, 'iron0', 5);
}

export function officeDecor(add: AddDecor): void {
  for (const v of [0, 1, 2]) add('desk', sprite(34, 37, (p) => desk(p, v)));
  for (const v of [0, 1]) add('deskPc', sprite(34, 39, (p) => deskPc(p, v, -1)), { on: [0, 1, 2, 3].map((f) => sprite(34, 39, (p) => deskPc(p, v, f))), fps: 2 });
  for (const v of [0, 1, 2]) add('chair', sprite(20, 26, (p) => chair(p, v)));
  for (const v of [0, 1, 2]) add('fileCabinet', sprite(17, 35, (p) => fileCabinet(p, v)));
  for (const v of [0, 1]) add('bookshelf', sprite(34, 42, (p) => bookshelf(p, v)));
  for (const v of [0, 1]) add('plant', sprite(19, 28, (p) => plant(p, v)));
  for (const v of [0, 1, 2]) add('papers', sprite(17, 17, (p) => papers(p, v), false));
  for (const v of [0, 1, 2]) add('stain', sprite(32, 32, (p) => stain(p, v), false));
  for (const v of [0, 1, 2]) add('cables', sprite(32, 16, (p) => cables(p, v), false));
  for (const v of [0, 1]) add('puddle', sprite(32, 14, (p) => puddle(p, v), false));
  for (const v of [0, 1]) add('floorArrow', sprite(16, 16, (p) => floorArrow(p, v), false));
  add('floorArrow', sprite(16, 16, (p) => floorArrow(p, 0, false, 'iron1'), false), { only: 'lift' });
  // In Storage the ways on are to the north: the cold dock and the reactor gate.
  const north = [2, 3].map((v) => sprite(16, 16, (p) => floorArrow(p, v, true), false));
  for (const px of placed('floorArrow', sprite(16, 16, (p) => floorArrow(p, 0), false), [[31, 22, north[0]], [32, 22, north[1]], [50, 15, north[1]], [51, 15, north[0]]])) add('floorArrow', px, { only: 'storage' });
  for (const v of [0, 1, 2]) add('floorStripe', sprite(32, 16, (p) => floorStripe(p, v), false));
  add('drain', sprite(16, 16, drain, false));
}
