// Sprites for everything the player can use. Frame names are listed beside each drawing; the views in
// env-objviews.ts choose between them. Lamps and screens use glow, cyan, amber3 and red3, which shine in the dark.
import type { RoomId } from '../core/types';
import { Px, bayer, hash, noise, type Atlas, type C } from './env-px';
import { BLUE, CARD, DARK, ENAMEL, GREEN, IRON, NAVY, PAINT, STEEL, box, drum, panel, screen, sprite, type Ramp } from './env-kit';

export const ROOM_IDS: RoomId[] = ['lab', 'storage', 'security', 'reactor', 'lift'];
const DOOR: Record<RoomId, Ramp> = { lab: BLUE, storage: NAVY, security: STEEL, reactor: BLUE, lift: NAVY };
export type Lamp = 'off' | 'on' | 'lock';
export const LAMPS: Lamp[] = ['off', 'on', 'lock'];
const lampColours: Record<Lamp, [C, C]> = { off: ['iron0', 'iron1'], on: ['cyan', 'glow'], lock: ['amber2', 'amber3'] };

// ------------------------------------------------------------------ doors in walls we face

/** Left half of a powered sliding door, 16x31. The right half is the same frame flipped. */
function leaf(p: Px, r: Ramp, lamp: Lamp): void {
  p.rect(0, 0, 16, 31, r[2]).hl(0, 0, 16, r[3]).vl(0, 0, 31, r[3]).hl(0, 30, 16, 'black').hl(0, 29, 16, r[3]);
  panel(p, 2, 3, 11, 10, r).rect(3, 4, 9, 8, r[2]).hl(3, 4, 9, r[3]);
  panel(p, 2, 16, 11, 11, r); for (let j = 0; j < 4; j++) p.hl(4, 18 + j * 2, 7, r[3]);
  p.vl(14, 1, 28, r[1]).vl(15, 0, 30, 'black').hl(1, 14, 13, r[1]).dots(r[0], 1, 1, 13, 1, 1, 28);
  p.rect(13, 10, 2, 9, 'black').vl(14, 11, 7, lampColours[lamp][0]).set(14, 14, lampColours[lamp][1]);
}
/** Overhead beam with the status strip, 40x9. */
function lintel(p: Px, w: number, lamp: Lamp): void {
  p.rect(0, 0, w, 9, 'iron1').hl(0, 0, w, 'iron3').hl(0, 1, w, 'iron2').hl(0, 7, w, 'iron0').hl(0, 8, w, 'black').vl(0, 0, 8, 'iron3').vl(w - 1, 1, 7, 'iron0');
  for (const x of [2, w - 4]) p.set(x, 3, 'bone').set(x, 4, 'black');
  const [a, b] = lampColours[lamp], c = w >> 1;
  p.rect(c - 9, 3, 18, 3, 'black');
  if (lamp === 'lock') p.art(c - 3, 2, ['..aa..', '.a..a.', '.bbbb.', '.bbbb.'], { a, b }).hl(c - 8, 4, 4, a).hl(c + 4, 4, 4, a);
  else if (lamp === 'on') p.hl(c - 8, 4, 16, a).hl(c - 3, 4, 6, b);
  else p.hl(c - 8, 4, 16, a).set(c - 5, 4, b);
}
function jamb(p: Px): void { p.rect(0, 0, 5, 33, 'iron1').vl(0, 0, 33, 'iron3').vl(1, 0, 33, 'iron2').vl(4, 0, 33, 'black').hl(0, 31, 5, 'iron0').hl(0, 32, 5, 'black').dots('bone', 2, 5, 2, 26).dots('black', 2, 6, 2, 27); }

/** Card slot (1 or 2 marks for which card) or keypad, 9x13. */
function reader(p: Px, kind: 'card1' | 'card2' | 'code', lamp: Lamp): void {
  p.rect(0, 0, 9, 12, 'iron1').hl(0, 0, 9, 'bone').vl(0, 0, 12, 'iron3').vl(8, 1, 11, 'iron0').hl(0, 12, 9, 'black');
  const [a, b] = lampColours[lamp];
  if (kind === 'code') { p.rect(2, 2, 5, 2, 'black').hl(3, 2, 3, lamp === 'off' ? 'iron0' : a); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) p.set(2 + i * 2, 6 + j * 2, lamp === 'off' ? 'iron3' : i === 1 && j === 1 ? b : 'bone'); }
  else { p.hl(2, 5, 5, 'black').hl(2, 6, 5, 'iron0').dots(b, 6, 2).dots('bone', 2, 9).rect(2, 2, 3, 2, 'black'); if (kind === 'card2') p.dots('bone', 4, 9); if (lamp !== 'off') p.hl(2, 5, 5, a); }
}

/** Hand-operated pressure door, 32x31, with the wheel at one of four turns. */
function wheelDoor(p: Px, turn: number): void {
  p.rect(0, 0, 32, 31, 'iron2').hl(0, 0, 32, 'iron0').vl(0, 0, 31, 'iron3').vl(31, 0, 31, 'iron0').hl(0, 29, 32, 'iron1').hl(0, 30, 32, 'black');
  p.frame(2, 2, 28, 26, 'iron1').hl(3, 3, 26, 'bone').vl(3, 3, 24, 'iron3').hl(3, 27, 26, 'iron0').vl(29, 3, 25, 'iron0');
  for (const [x, y] of [[5, 5], [26, 5], [5, 24], [26, 24], [5, 14], [26, 14]]) p.set(x, y, 'bone').set(x, y + 1, 'black');
  p.rect(0, 6, 2, 5, 'iron3').rect(0, 20, 2, 5, 'iron3').hl(0, 10, 2, 'black').hl(0, 24, 2, 'black');
  for (let y = 22; y < 29; y++) for (let x = 4; x < 29; x++) if (noise(x, y, 5, 17) > 0.62) p.set(x, y, bayer(x, y, 8) ? 'amber0' : 'amber1');
  wheel(p, 8, 7, 16, turn);
}
function wheel(p: Px, x: number, y: number, d: number, turn: number, rim: Ramp = PAINT): void {
  const c = d / 2 - 0.5;
  for (let j = 0; j < d; j++) for (let i = 0; i < d; i++) {
    const r = Math.hypot(i - c, j - c);
    if (r <= d / 2 && r > d / 2 - 2.2) p.set(x + i, y + j, i + j < d * 0.75 ? rim[0] : i + j > d * 1.3 ? rim[3] : rim[1]);
    else if (r <= d / 2 - 2.2) p.shadeAt(x + i, y + j, 1);
  }
  for (let k = 0; k < 4; k++) { const a = (k / 4 + turn / 16) * Math.PI * 2; for (let s = 1; s < d / 2 - 1; s++) p.set(Math.round(x + c + Math.cos(a) * s), Math.round(y + c + Math.sin(a) * s), rim[k > 1 ? 0 : 2]); }
  p.rect(Math.round(x + c) - 1, Math.round(y + c) - 1, 3, 3, 'iron3').set(Math.round(x + c), Math.round(y + c), 'iron0');
}

// ------------------------------------------------------------------ doors in walls that run away from us

/** Top edge of a sliding slab, 10x64. */
function slabTop(p: Px, r: Ramp, lamp: Lamp, manual: boolean): void {
  p.rect(0, 0, 10, 64, r[2]).vl(0, 0, 64, r[0]).vl(1, 0, 64, r[1]).vl(8, 0, 64, r[3]).vl(9, 0, 64, 'black');
  for (let y = 5; y < 64; y += 12) p.hl(1, y, 8, r[3]).hl(1, y + 1, 8, r[1]).dots('bone', 3, y + 6, 6, y + 6);
  if (manual) { for (let y = 20; y < 48; y++) for (let x = 2; x < 8; x++) if (noise(x, y, 4, 19) > 0.66) p.set(x, y, 'amber1'); return; }
  const [a, b] = lampColours[lamp];
  p.rect(4, 14, 2, 36, 'black').vl(4, 15, 34, a).vl(4, 28, 8, b);
}
/** End of the slab once it starts to open, 10x32. */
function slabEnd(p: Px, r: Ramp): void {
  p.rect(0, 0, 10, 32, r[2]).hl(0, 0, 10, r[0]).vl(0, 0, 32, r[1]).vl(9, 0, 32, 'black').vl(8, 1, 30, r[3]).hl(0, 31, 10, 'black').vl(4, 3, 26, 'black').vl(5, 3, 26, r[1]);
  for (const y of [4, 15, 26]) p.hl(2, y, 6, r[3]).hl(2, y + 1, 6, r[1]);
}

// ------------------------------------------------------------------ lift

function liftLeaf(p: Px, on: boolean): void { // left half, 32x36
  p.rect(0, 0, 32, 36, 'iron3').hl(0, 0, 32, 'iron1').hl(0, 1, 32, 'iron2').hl(0, 34, 32, 'iron1').hl(0, 35, 32, 'black').vl(31, 0, 36, 'black').vl(30, 1, 34, 'bone').vl(0, 0, 36, 'iron1');
  for (let x = 3; x < 28; x += 4) p.vl(x, 3, 29, x % 8 === 3 ? 'bone' : 'iron2').vl(x + 1, 3, 29, 'iron2');
  p.rect(2, 14, 28, 9, 'iron2').hl(2, 14, 28, 'bone').hl(2, 22, 28, 'iron0');
  for (let i = 0; i < 28; i++) for (let j = 0; j < 7; j++) if ((i + j) % 10 < 5) p.set(2 + i, 15 + j, j === 0 ? 'skin2' : 'amber1'); else p.set(2 + i, 15 + j, 'iron0');
  for (let y = 3; y < 33; y++) for (let x = 1; x < 30; x++) if (noise(x, y, 6, 23) > 0.8) p.shadeAt(x, y);
  p.vl(29, 4, 28, on ? 'cyan' : 'iron1');
}
function liftHead(p: Px, mode: 'dead' | 'idle' | 'call' | 'here', f: number): void { // 80x20
  p.rect(0, 0, 80, 20, 'iron2').hl(0, 0, 80, 'white').hl(0, 1, 80, 'bone').hl(0, 2, 80, 'iron3').vl(0, 0, 19, 'iron3').vl(79, 2, 17, 'iron0').hl(0, 17, 80, 'iron1').hl(0, 18, 80, 'iron0').hl(0, 19, 80, 'black');
  for (const x of [3, 11, 67, 75]) p.set(x, 5, 'bone').set(x, 6, 'black').set(x, 14, 'bone').set(x, 15, 'black');
  p.caps(6, 7, 'B4', 'iron0').rect(24, 4, 32, 12, 'black').frame(23, 3, 34, 14, 'iron0').hl(23, 17, 34, 'iron3');
  const arrow = (x: number, c: C): void => { p.art(x, 6, ['...c...', '..ccc..', '.ccccc.', 'ccccccc', '..ccc..', '..ccc..', '..ccc..'], { c }); };
  if (mode === 'here') { arrow(28, 'glow'); arrow(45, 'glow'); p.rect(37, 7, 6, 6, 'cyan').rect(38, 8, 4, 4, 'glow'); }
  else if (mode === 'call') { for (let i = 0; i < 3; i++) arrow(26 + i * 10, i === f % 3 ? 'glow' : i === (f + 2) % 3 ? 'cyan' : 'teal0'); }
  else if (mode === 'idle') { p.hl(28, 10, 24, 'teal1').hl(37, 10, 6, 'cyan'); }
  else p.line(26, 14, 34, 6, 'navy').line(28, 14, 36, 6, 'coal');
  for (let i = 0; i < 3; i++) p.rect(60 + i * 3, 8, 2, 5, mode === 'dead' ? 'iron0' : mode === 'here' || i === f % 3 ? 'cyan' : 'teal0');
}
function liftCabin(p: Px): void { // 64x48
  p.rect(0, 0, 64, 48, 'black').rect(3, 0, 58, 26, 'iron3');
  for (let x = 3; x < 61; x += 14) p.rect(x, 0, 14, 25, 'iron3').vl(x, 0, 25, 'bone').vl(x + 13, 0, 25, 'iron2').line(x + 3, 22, x + 9, 12, 'bone').line(x + 5, 23, x + 11, 13, 'bone');
  p.hl(3, 18, 58, 'white').hl(3, 19, 58, 'iron2').hl(3, 20, 58, 'iron1').hl(3, 24, 58, 'iron2').hl(3, 25, 58, 'iron0').rect(50, 13, 6, 9, 'iron1').hl(50, 13, 6, 'bone').dots('glow', 52, 15, 52, 17).dots('cyan', 54, 15, 54, 17, 52, 19);
  p.rect(1, 26, 62, 22, 'iron2'); for (let y = 27; y < 47; y += 4) for (let x = 3 + (y % 8 === 3 ? 0 : 4); x < 60; x += 8) p.hl(x, y, 3, 'iron3').hl(x, y + 1, 3, 'iron1');
  p.vl(0, 0, 48, 'black').vl(63, 0, 48, 'black').vl(1, 0, 48, 'iron1').vl(2, 0, 48, 'iron2').vl(62, 0, 48, 'iron0').vl(61, 0, 48, 'iron1').hl(1, 26, 62, 'iron1').dither(1, 27, 62, 2, 'iron0', 8).hl(0, 47, 64, 'iron3').hl(0, 46, 64, 'iron0');
}

// ------------------------------------------------------------------ cabinets and controls (all stand on one tile)

function powerPanel(p: Px, mode: 'live' | 'dead' | 'spent', f: number): void { // 24x36
  box(p, 1, 2, 16, 4, 30, IRON);
  p.rect(3, 8, 12, 20, 'black').frame(2, 7, 14, 22, 'iron1');
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const up = mode === 'spent' ? false : (i + j) % 2 === 0; p.rect(4 + i * 4, 10 + j * 5, 2, 4, 'iron1').rect(4 + i * 4, 10 + j * 5 + (up ? 0 : 2), 2, 2, mode === 'live' && up ? 'mist' : 'iron2'); }
  p.hl(4, 25, 10, 'skin2').hl(4, 26, 10, 'amber1').rect(4, 30, 10, 2, 'iron1');
  // Door swung open to the right, with the wiring diagram inside.
  p.rect(18, 5, 5, 26, 'iron2').vl(18, 5, 26, 'iron0').hl(18, 5, 5, 'bone').vl(22, 6, 25, 'iron1').rect(19, 9, 3, 7, 'bone').dots('iron2', 20, 10, 20, 12, 20, 14).art(19, 20, ['.a.', 'aa.', '.aa', '.a.'], { a: 'amber1' });
  p.rect(6, 3, 6, 3, 'black');
  if (mode === 'live') p.hl(7, 4, 4, 'cyan').set(7 + (f % 4), 4, 'glow'); else if (mode === 'spent') p.hl(7, 4, 2, 'red2'); else p.hl(7, 4, 4, 'iron0');
  p.vl(4, 0, 2, 'iron2').vl(5, 0, 2, 'iron0').vl(12, 0, 2, 'iron2').vl(13, 0, 2, 'iron0').hl(1, 35, 16, 'iron0');
}

type Term = 'laser' | 'grid' | 'pump';
function terminal(p: Px, kind: Term, f: number): void { // f: -1 dead, 0..3 waiting, 9 solved. 20x36
  const on = f >= 0, solved = f === 9, r = kind === 'grid' ? NAVY : kind === 'pump' ? IRON : STEEL;
  box(p, 3, 18, 14, 4, 13, r); p.rect(5, 24, 10, 7, r[3]).hl(5, 24, 10, 'black'); for (let j = 0; j < 3; j++) p.hl(6, 26 + j * 2, 8, 'black');
  p.rect(4, 19, 12, 2, 'iron0'); for (let i = 0; i < 6; i++) p.set(5 + i * 2, 19, on ? 'mist' : 'iron3').set(4 + i * 2, 20, 'iron3');
  p.rect(1, 2, 18, 15, r[2]).hl(1, 2, 18, r[0]).vl(1, 2, 15, r[1]).vl(18, 3, 14, r[3]).hl(1, 16, 18, r[3]).rect(7, 17, 6, 2, 'iron0');
  screen(p, 3, 4, 14, 10, on);
  if (solved) { p.rect(3, 4, 14, 10, 'teal1').art(6, 6, ['......g', '.....gg', 'g...gg.', 'gg.gg..', '.ggg...', '..g....'], { g: 'glow' }); }
  else if (on) { // an unfinished circuit and a cursor asking for attention
    p.art(4, 5, kind === 'pump' ? ['cc..cccc..cc', '.c..c..c..c.', '.cccc..cccc.', '............'] : kind === 'grid' ? ['c.cc.cc.cc.c', 'ccc.c..c.ccc', 'c...cccc...c', 'cc.c....c.cc'] : ['ccccc..ccccc', '............', 'ccc..cc..ccc', '............'], { c: 'cyan' });
    p.hl(4, 11, 6, 'cyan'); if (f % 2 === 0) p.rect(11, 10, 3, 2, 'glow'); p.hl(3, 4 + f * 3, 14, 'teal1');
  }
  p.set(16, 15, on ? 'glow' : 'iron0').hl(3, 15, 5, 'iron1');
  if (kind === 'laser') p.rect(12, 25, 4, 4, 'amber1').set(13, 26, 'black').set(14, 27, 'black');
  if (kind === 'grid') p.vl(3, 0, 2, 'iron3').vl(16, 0, 2, 'iron3').rect(6, 0, 8, 2, 'slate').hl(6, 0, 8, 'haze');
  if (kind === 'pump') p.vl(1, 19, 15, 'skin2').vl(2, 19, 15, 'amber1').vl(18, 19, 15, 'skin2').vl(19, 19, 15, 'amber1');
  p.hl(3, 34, 14, 'black');
}

function craneSwitch(p: Px, on: boolean, thrown: boolean, f: number): void { // 20x34
  box(p, 3, 14, 14, 5, 14, PAINT); for (let i = 0; i < 14; i++) for (let j = 0; j < 4; j++) p.set(3 + i, 28 + j, (i + j) % 6 < 3 ? 'skin2' : 'black'); p.hl(3, 32, 14, 'black');
  p.rect(5, 21, 4, 5, 'black').dots(on ? (thrown ? 'glow' : 'cyan') : 'iron1', 6, 22, 7, 22).dots(on && !thrown && f % 2 ? 'glow' : 'iron1', 6, 24).rect(11, 21, 4, 5, 'iron1').hl(11, 21, 4, 'iron3').art(11, 22, ['.ii.', 'i..i', '..i.'], { i: 'bone' });
  p.rect(6, 15, 8, 3, 'black').hl(6, 15, 8, 'iron1');
  if (thrown) p.line(10, 16, 15, 10, 'iron3').line(11, 16, 16, 10, 'iron1').rect(14, 7, 4, 4, 'red1').hl(14, 7, 4, 'skin2'); else p.line(10, 16, 5, 7, 'iron3').line(11, 16, 6, 7, 'iron1').rect(3, 4, 4, 4, 'red1').hl(3, 4, 4, 'skin2');
}
function valve(p: Px, turn: number, open: boolean): void { // 20x34
  for (let i = 0; i < 6; i++) p.vl(7 + i, 5, 28, (['amber0', 'skin2', 'skin2', 'amber1', 'amber1', 'amber0'] as C[])[i]);
  for (const y of [4, 28]) p.rect(5, y, 10, 4, 'iron2').hl(5, y, 10, 'bone').hl(5, y + 3, 10, 'iron0').vl(14, y + 1, 3, 'iron0');
  p.rect(4, 32, 12, 2, 'iron1').hl(4, 32, 12, 'iron2').oval(3, 9, 14, 14, 'iron0');
  wheel(p, 2, 8, 16, turn, [open ? 'bone' : 'skin2', open ? 'moss2' : 'red1', open ? 'moss1' : 'red1', open ? 'moss0' : 'red0']);
  p.rect(13, 0, 6, 6, 'iron3').oval(13, 0, 6, 6, 'bone').dots('black', 16, 3).set(open ? 17 : 14, open ? 2 : 4, 'red1');
}
function reactorSwitch(p: Px, mode: 'dead' | 'wait' | 'ready' | 'done', f: number): void { // 30x46
  box(p, 1, 20, 28, 7, 17, DARK); p.rect(3, 29, 24, 12, 'iron0').hl(3, 29, 24, 'black');
  for (let i = 0; i < 24; i++) for (let j = 0; j < 4; j++) p.set(3 + i, 37 + j, (i + j) % 8 < 4 ? 'amber1' : 'black');
  p.text(6, 31, 'START', mode === 'ready' || mode === 'done' ? 'glow' : 'iron2');
  const lamp: C = mode === 'done' ? 'glow' : mode === 'ready' ? (f % 2 ? 'glow' : 'cyan') : 'iron1';
  for (let i = 0; i < 4; i++) p.rect(4 + i * 6, 22, 4, 2, 'black').hl(5 + i * 6, 22, 2, mode === 'wait' ? (i === 0 ? 'cyan' : 'iron1') : lamp);
  // Uprights and the two-handed bar
  const y = mode === 'done' ? 17 : 6;
  for (const x of [5, 22]) p.rect(x, 2, 3, 21, 'iron2').vl(x, 2, 21, 'bone').vl(x + 2, 3, 20, 'iron0').hl(x, 2, 3, 'bone').vl(x + 1, 4, 17, 'black');
  p.rect(2, y, 26, 5, 'red1').hl(2, y, 26, 'skin2').hl(2, y + 4, 26, 'red0').rect(8, y + 1, 14, 3, 'iron1'); for (let x = 9; x < 21; x += 2) p.vl(x, y + 1, 3, 'iron3');
  p.hl(1, 44, 28, 'black');
}
function liftButton(p: Px, mode: 'dead' | 'idle' | 'ready' | 'called', f: number): void { // 16x34
  p.rect(5, 16, 6, 16, 'iron2').vl(5, 16, 16, 'bone').vl(10, 16, 16, 'iron0').hl(3, 31, 10, 'iron1').hl(3, 32, 10, 'black');
  p.rect(1, 2, 14, 16, 'iron3').hl(1, 2, 14, 'white').vl(1, 2, 16, 'bone').vl(14, 3, 15, 'iron1').hl(1, 17, 14, 'iron1').rect(3, 4, 10, 11, 'black');
  const c: C = mode === 'called' ? (f % 3 === 2 ? 'cyan' : 'glow') : mode === 'ready' ? (f % 2 ? 'glow' : 'cyan') : mode === 'idle' ? 'teal1' : 'iron1';
  p.art(4, 5, ['...cc...', '..cccc..', '.cccccc.', 'cccccccc', '...cc...', '...cc...', '...cc...', '...cc...'], { c });
}

// ------------------------------------------------------------------ machines

function centrifuge(p: Px, f: number, lit: boolean): void { // 34x46
  drum(p, 1, 9, 32, 16, 34, ENAMEL); p.oval(5, 11, 24, 12, 'iron1').oval(6, 12, 22, 10, 'black').ring(5, 11, 24, 12, 'steel');
  const n = f < 0 ? 0 : f;
  for (let k = 0; k < 6; k++) { const a = ((k + n / 4) / 6) * Math.PI * 2, x = Math.round(16.5 + Math.cos(a) * 7.5), y = Math.round(16.5 + Math.sin(a) * 3.2); p.rect(x - 1, y - 1, 3, 2, f >= 0 && (k + n) % 2 ? 'mist' : 'haze').set(x, y - 1, 'frost'); }
  p.rect(15, 15, 4, 3, 'iron3').hl(15, 15, 4, 'bone');
  p.rect(23, 1, 9, 12, 'mist').hl(23, 1, 9, 'bone').vl(31, 2, 11, 'steel').hl(23, 12, 9, 'steel').rect(25, 3, 5, 7, 'haze').line(25, 9, 29, 4, 'frost'); // raised lid
  p.rect(8, 29, 17, 8, 'steel').hl(8, 29, 17, 'slate').hl(8, 36, 17, 'frost').rect(10, 31, 7, 4, lit ? 'teal0' : 'black'); if (lit) p.hl(11, 32, f >= 0 ? 2 + (n % 4) : 3, 'glow').hl(11, 33, 4, 'cyan');
  p.dots(f >= 0 ? 'glow' : lit ? 'cyan' : 'iron1', 20, 32, 22, 32).dots('red1', 22, 34);
  p.hl(4, 42, 26, 'steel').rect(3, 43, 5, 2, 'iron0').rect(26, 43, 5, 2, 'iron0');
}
function conveyor(p: Px, f: number, lit: boolean): void { // 66x32
  p.rect(1, 13, 64, 9, 'iron0').hl(1, 12, 64, 'iron3').hl(1, 13, 64, 'black').hl(1, 21, 64, 'black');
  for (let x = 0; x < 64; x += 8) p.vl(1 + ((x + f * 2) % 64), 14, 7, 'iron2').vl(2 + ((x + f * 2) % 64), 14, 7, 'coal');
  p.rect(1, 22, 64, 4, 'iron2').hl(1, 22, 64, 'bone').hl(1, 25, 64, 'iron0'); for (let x = 4; x < 62; x += 6) p.rect(x, 23, 2, 2, 'iron3').set(x + 1, 24, 'iron0');
  for (const x of [4, 22, 41, 59]) p.rect(x, 26, 3, 5, 'iron2').vl(x, 26, 5, 'iron3').hl(x - 1, 30, 5, 'black');
  for (const at of [6, 38]) { const x = 1 + ((at + f * 2) % 64), t = new Px(14, 14); box(t, 0, 0, 13, 4, 9, CARD); t.vl(6, 0, 8, 'bone').vl(7, 0, 8, 'amber1').rect(2, 7, 3, 3, 'bone'); for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { const c = t.get(i, j); if (c) p.set(1 + ((x - 1 + i) % 64), 5 + j, c); } }
  p.rect(26, 22, 13, 7, 'amber1').hl(26, 22, 13, 'skin2').hl(26, 28, 13, 'amber0').rect(28, 24, 4, 3, 'black').set(29, 25, lit ? 'glow' : 'iron1').set(30, 25, lit ? 'cyan' : 'iron1').rect(34, 24, 3, 3, 'red1').hl(34, 24, 3, 'skin2');
}
function printer(p: Px, f: number, lit: boolean): void { // 18x32
  box(p, 1, 9, 16, 5, 16, IRON); p.rect(3, 10, 12, 3, 'iron1').hl(3, 10, 12, 'iron0').rect(3, 17, 12, 3, 'black').rect(3, 22, 12, 4, 'iron1').hl(3, 22, 12, 'iron3').hl(6, 24, 6, 'iron0');
  p.rect(11, 14, 5, 2, 'black').set(12, 14, lit ? 'glow' : 'iron1').set(14, 14, lit ? 'cyan' : 'iron1');
  p.rect(4, 2, 10, 9, 'bone').vl(13, 2, 9, 'iron3').hl(4, 2, 10, 'iron3'); for (let j = 0; j < 4; j++) p.hl(5, 3 + j * 2 + (f > 0 ? f % 2 : 0), 4 + ((j * 3 + Math.max(0, f)) % 4), 'iron2');
  const out = f < 0 ? 3 : 1 + (f % 6) * 2; p.rect(4, 18, 10, out, 'bone').hl(4, 18 + out, 10, 'iron2'); for (let j = 1; j < out - 1; j += 2) p.hl(5, 18 + j, 6 - (j % 3), 'iron3');
  p.rect(2, 30, 3, 1, 'iron0').rect(13, 30, 3, 1, 'iron0');
}
function steamer(p: Px, f: number, lit: boolean): void { // 20x52, room for steam above
  drum(p, 3, 26, 14, 6, 22, STEEL); p.rect(1, 45, 18, 5, 'iron1').hl(1, 45, 18, 'iron3').hl(1, 49, 18, 'black').dots('bone', 3, 47, 16, 47);
  for (let i = 0; i < 5; i++) p.vl(8 + i, 17, 12, (['iron1', 'bone', 'iron3', 'iron2', 'iron0'] as C[])[i]); p.rect(6, 15, 9, 3, 'iron2').hl(6, 15, 9, 'bone').hl(6, 17, 9, 'black');
  p.oval(5, 33, 8, 8, 'iron1').oval(6, 34, 6, 6, 'bone').line(9, 37, f >= 0 ? 11 : 7, f >= 0 ? 35 : 38, 'red1').rect(14, 34, 5, 5, 'iron2').hl(14, 34, 5, 'bone').set(16, 36, lit ? (f >= 0 ? 'glow' : 'cyan') : 'iron0');
  if (f >= 0) for (let k = 0; k < 4; k++) {
    const age = ((k * 4 + f * 2) % 16) / 16, r = 2 + age * 6, cx = 10 + Math.sin(k * 2.1 + age * 3) * 3 * age, cy = 14 - age * 12;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 20; x++) if (Math.hypot(x - cx, y - cy) < r && bayer(x, y, Math.round(14 - age * 12))) p.set(x, y, Math.hypot(x - cx + 1.5, y - cy + 1.5) < r * 0.5 ? 'bone' : age > 0.5 ? 'mist' : 'frost');
  }
}

// ------------------------------------------------------------------ small things

const ITEMS: Record<string, (p: Px) => void> = {
  // Both cards are plainly cards: photo, stripe, punched corner. The second is dark with a double stripe.
  card1: (p) => { p.art(1, 1, ['wwwwwwwwwww', 'wppwwwwwbbw', 'wpqwiiiwwww', 'wqqwwwwwwww', 'ccccccccccc', 'wwwwwwwwwww', 'ddddddddddd'], { w: 'bone', p: 'steel', q: 'slate', i: 'iron3', b: 'iron0', c: 'cyan', d: 'iron3' }); },
  card2: (p) => { p.art(1, 1, ['hhhhhhhhhhh', 'hppsssssbbs', 'hpqsmmmssss', 'ccccccccccc', 'sssssssssss', 'ccccccccccc', 'ddddddddddd'], { h: 'haze', s: 'steel', m: 'frost', p: 'bone', q: 'mist', b: 'black', c: 'cyan', d: 'navy' }); },
  wedge: (p) => { p.art(1, 1, ['.........ss', '.......ssaa', '.....ssaaad', '...ssaaaaad', '.ssaaaaaadd', 'saaaaaaaadd', 'ddddddddddd'], { s: 'skin2', a: 'amber1', d: 'amber0' }).dots('bone', 10, 1); },
  fuse: (p) => { p.art(0, 2, ['.ww......ww.', 'wiibffffbiiw', 'wiifcggcfiiw', 'iiimmccmmiii', '.dd......dd.'], { w: 'bone', i: 'iron3', b: 'bone', f: 'frost', m: 'haze', g: 'glow', c: 'cyan', d: 'iron1' }); },
  bolts: (p) => { p.art(1, 0, ['.www.......', 'wwiww......', 'wi.iw..www.', 'iwiwi.wwiww', '.iii..wi.iw', '..www.iwiwi', '.wwiww.iii.', '.wi.iw.....', '.iwiwi.....', '..iii......'], { w: 'bone', i: 'iron3' }).dots('black', 3, 2, 9, 4, 4, 7); },
};
function bin(p: Px): void { // 20x24
  box(p, 1, 5, 18, 8, 10, BLUE); p.rect(3, 6, 14, 6, 'black').hl(3, 6, 14, 'slate');
  for (let i = 0; i < 26; i++) { const x = 3 + Math.floor(hash(i, 1, 4) * 13), y = 7 + Math.floor(hash(i, 2, 4) * 5); p.set(x, y, i % 3 ? 'iron3' : 'bone').set(x + 1, y, 'iron2'); if (i % 4 === 0) p.set(x, y + 1, 'iron1'); }
  p.art(7, 15, ['.wwww.', 'wwddww', 'wwddww', '.wwww.'], { w: 'bone', d: 'steel' }).hl(3, 21, 14, 'slate').vl(1, 14, 8, 'mist').rect(2, 3, 5, 3, 'iron2').hl(2, 3, 5, 'bone').rect(3, 1, 3, 2, 'iron3');
}
function datapad(p: Px, state: 'unread' | 'blink' | 'read'): void { // 14x13
  p.art(1, 1, ['...iiiiiii..', '..isssssssi.', '..isssssssd.', '.issssssssd.', '.isssssssd..', '.isssssssd..', 'iiiiiiiiid..', 'dddddddddd..'], { i: 'iron3', s: state === 'read' ? 'black' : 'teal0', d: 'iron0' });
  if (state === 'read') p.dots('navy', 5, 3, 6, 2); else p.hl(5, 3, 4, 'cyan').hl(4, 4, 5, 'cyan').hl(4, 6, 3, 'cyan');
  if (state === 'blink') p.rect(8, 5, 2, 2, 'glow');
  p.hl(2, 9, 10, 'black');
}
/** Shelter tag. It glows faintly, and it is on every hiding place and nothing else. */
function shelter(p: Px, x: number, y: number): void { p.art(x, y, ['wwwwwww', 'wwbbbww', 'wwbbbww', 'wwwwwww', 'wbbbbbw', 'wbbbbbw', 'ddddddd'], { w: 'white', b: 'black', d: 'iron2' }); }
// Hiding places are always green, and open until you are inside.
function locker(p: Px, pose: 'shut' | 'ajar' | 'wide' | 'eyes' | 'blink'): void { // 22x37
  const r = GREEN;
  box(p, 1, 1, 16, 4, 31, r); p.hl(1, 35, 16, 'black');
  if (pose === 'wide' || pose === 'ajar') {
    p.rect(3, 6, 12, 28, 'black').hl(3, 6, 12, 'ink').hl(4, 9, 10, 'iron1').vl(7, 9, 3, 'iron2').line(7, 12, 5, 15, 'coal').line(7, 12, 10, 15, 'coal').rect(5, 15, 6, 9, 'coal').hl(3, 33, 12, r[3]);
    const w = pose === 'wide' ? 4 : 8, x = pose === 'wide' ? 17 : 9;
    p.rect(x, 5, w, 30, r[2]).vl(x, 5, 30, r[1]).hl(x, 5, w, r[0]).vl(x + w - 1, 6, 29, r[3]).hl(x, 34, w, 'black').vl(x + (w >> 1), 9, 4, 'black');
    return;
  }
  const inside = pose !== 'shut', w = inside ? 14 : 11;
  if (!inside) p.rect(2, 6, 14, 29, 'black').vl(15, 6, 29, r[3]);
  panel(p, 2, 6, w, inside ? 28 : 29, r);
  if (!inside) p.vl(12, 6, 29, r[0]).hl(2, 34, 11, r[3]);
  for (let j = 0; j < 4; j++) p.hl(4, 9 + j * 2, w - 4, 'black').hl(4, 10 + j * 2, w - 4, r[1]);
  p.rect(w - 3, 27, 2, 5, 'iron1').vl(w - 3, 27, 5, 'bone');
  shelter(p, inside ? 5 : 4, 18);
  if (inside) { p.rect(4, 11, 10, 3, 'black'); if (pose === 'eyes') p.rect(6, 12, 2, 1, 'white').rect(10, 12, 2, 1, 'white').set(7, 12, 'bone').set(11, 12, 'bone'); }
}
function gurney(p: Px, pose: 'empty' | 'in' | 'out' | 'lift'): void { // 38x30
  for (const x of [4, 31]) p.vl(x, 17, 9, 'iron3').vl(x + 1, 17, 9, 'iron1').rect(x - 1, 26, 4, 3, 'iron0').set(x, 27, 'iron3'); p.hl(5, 22, 27, 'iron2').hl(5, 23, 27, 'iron0');
  p.rect(1, 12, 36, 6, 'iron2').hl(1, 12, 36, 'bone').hl(1, 17, 36, 'iron0').rect(2, 7, 34, 7, 'mist').hl(2, 7, 34, 'frost').hl(2, 13, 34, 'haze').rect(3, 6, 8, 6, 'bone').hl(3, 11, 8, 'haze').vl(10, 7, 4, 'mist');
  // A green drape hangs almost to the floor. Its front is parted until someone is under it.
  const top = (x: number): number => pose === 'empty' ? 7 : pose === 'lift' ? 4 - Math.round(3 * Math.sin((x - 9) / 8)) : Math.round(7 - (x < 18 ? 5 * Math.sin((x - 8) / 10 * Math.PI) ** 2 : 3.6 * Math.sin((x - 16) / 18 * Math.PI) ** 2) - (pose === 'out' ? 1 : 0));
  for (let x = pose === 'empty' ? 12 : 7; x < 36; x++) {
    const y0 = Math.max(1, top(x)), y1 = 26 + [0, 1, 1, 0, 0, -1, 0, 1][x & 7], f = (x * 5) % 11;
    p.vl(x, y0, y1 - y0, 'moss2').set(x, y0, 'bone').vl(x, 14, y1 - 14, f < 2 ? 'moss0' : f < 6 ? 'moss1' : 'moss2').set(x, y1 - 1, 'moss0').set(x, 13, 'moss1');
    if (pose !== 'empty' && x % 7 === 3) p.vl(x, y0 + 3, 4, 'moss1');
    const gap = Math.abs(x - 18);
    if ((pose === 'empty' || pose === 'lift') && gap < 5) p.vl(x, 15 + gap * 2, Math.max(0, y1 - 15 - gap * 2), 'black').set(x, 14 + gap * 2, 'bone');
  }
  shelter(p, 26, 15);
  p.vl(1, 5, 8, 'iron3').vl(36, 5, 8, 'iron2').hl(1, 5, 2, 'bone').hl(35, 5, 2, 'bone');
}

/** Fan duct set in a wall face, 20x20. f: 0..3 spinning blur, 4 stopped with the grille hanging open, 5 plain opening. */
function duct(p: Px, f: number): void {
  p.rect(1, 1, 18, 18, 'iron2').hl(1, 1, 18, 'bone').vl(1, 1, 18, 'iron3').vl(18, 2, 17, 'iron0').hl(1, 18, 18, 'iron0').rect(3, 3, 14, 13, 'ink').dots('iron0', 2, 2, 17, 2, 2, 16, 17, 16);
  if (f < 5) for (let k = 0; k < 4; k++) {
    const a0 = (k / 4 + (f < 4 ? f / 16 : 0.06)) * Math.PI * 2;
    for (let y = 3; y < 16; y++) for (let x = 3; x < 17; x++) {
      const dx = x - 9.5, dy = y - 9, r = Math.hypot(dx, dy); if (r > 6.4 || r < 1.4) continue;
      const d = ((Math.atan2(dy, dx) - a0 - r * 0.1) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2);
      if (f < 4 ? d < 0.95 && bayer(x, y, d < 0.45 ? 14 : 8) : d < 0.55) p.set(x, y, f < 4 ? (d < 0.3 ? 'iron3' : 'iron1') : d < 0.18 ? 'iron3' : 'iron2');
    }
  }
  if (f < 5) p.rect(8, 8, 3, 3, 'iron3').set(9, 9, 'iron0');
  if (f < 4) { for (let y = 5; y < 16; y += 3) p.hl(3, y, 14, 'iron1'); }
  else { p.rect(2, 16, 16, 4, 'iron1').hl(2, 16, 16, 'bone').hl(2, 19, 16, 'black'); for (let x = 4; x < 17; x += 3) p.rect(x, 17, 2, 2, 'black'); } // grille down
}
/** The same duct in a wall we do not face: a hood on the edge of the wall top. Drawn opening to the east, 12x18. */
function ductSide(p: Px, f: number): void {
  p.rect(1, 1, 9, 16, 'iron2').hl(1, 1, 9, 'bone').vl(1, 1, 16, 'iron3').hl(1, 16, 9, 'iron0').rect(7, 3, 4, 12, 'ink').vl(10, 2, 14, f < 4 ? 'iron1' : 'black').dots('bone', 3, 3, 3, 14);
  if (f < 4) p.vl(8, 4 + f, 3, 'iron3').vl(8, 10 + f - (f > 1 ? 4 : 0), 3, 'iron2'); else p.vl(8, 7, 5, 'iron3').hl(9, 16, 3, 'iron2');
}

function laserPost(p: Px, on: boolean, f: number): void { // 7x19, foot at the bottom
  p.rect(1, 1, 5, 16, 'iron1').vl(1, 1, 16, 'iron3').vl(5, 2, 15, 'iron0').hl(1, 1, 5, 'bone').hl(0, 17, 7, 'iron2').hl(0, 18, 7, 'black').rect(2, 3, 3, 3, 'black').rect(2, 10, 3, 3, 'black');
  p.set(3, 4, on ? (f % 2 ? 'red2' : 'red3') : 'iron2').set(3, 11, on ? (f % 2 ? 'red3' : 'red2') : 'iron2').hl(2, 7, 3, 'amber1');
}
function hatch(p: Px, open: boolean, f: number): void { // 22x24
  p.oval(1, 6, 20, 16, 'iron0').oval(1, 5, 20, 16, 'iron2').ring(1, 5, 20, 16, 'iron3').dots('bone', 3, 13, 18, 13, 6, 7, 15, 7, 6, 18, 15, 18);
  if (open) {
    p.oval(4, 7, 14, 12, 'ink').ring(4, 7, 14, 12, 'black'); for (const x of [8, 13]) p.vl(x, 8, 10, 'iron3'); for (const y of [10, 13, 16]) p.hl(8, y, 6, y === 10 ? 'bone' : y === 13 ? 'iron3' : 'iron1');
    p.oval(3, 0, 16, 7, 'iron2').ring(3, 0, 16, 7, 'iron3').hl(6, 1, 10, 'bone').hl(6, 5, 10, 'iron0').rect(9, 2, 4, 2, 'iron0').set(3, 14, f % 2 ? 'glow' : 'cyan');
  } else {
    p.oval(3, 6, 16, 13, 'iron1').ring(3, 6, 16, 13, 'black').oval(4, 7, 14, 11, 'iron2').hl(7, 7, 8, 'bone').rect(9, 9, 4, 7, 'iron1').hl(7, 12, 8, 'iron3').hl(7, 13, 8, 'black').vl(11, 9, 7, 'iron3').set(11, 12, 'bone').line(5, 16, 9, 17, 'iron1');
  }
}

/** Big freight container hanging from the crane. w and h are its footprint in pixels. */
export function drawContainer(w: number, h: number): Px {
  const front = 34, p = new Px(w + 4, h + front + 34), X = 2, T = 30, hi: Ramp = RUST;
  // Chains up to the hook ring
  const cx = X + (w >> 1), chainTo = (x: number, y: number): void => { const n = Math.max(Math.abs(cx - x), y - 6); for (let i = 0; i <= n; i++) { const a = Math.round(cx + (x - cx) * i / n), b = Math.round(6 + (y - 6) * i / n); p.set(a, b, i % 3 === 2 ? 'iron0' : 'iron3').set(a + 1, b, 'iron1'); } };
  p.rect(X, T, w, h, hi[1]);
  for (let x = 0; x < w; x += 6) p.vl(X + x, T, h, hi[0]).vl(X + x + 4, T, h, hi[2]).vl(X + x + 5, T, h, hi[3]);
  p.frame(X, T, w, h, hi[2]).hl(X, T, w, hi[0]);
  const Y = T + h;
  p.rect(X, Y, w, front, hi[2]).hl(X, Y, w, hi[0]).hl(X, Y + 1, w, hi[1]).hl(X, Y + 2, w, hi[3]);
  for (let x = 3; x < w - 5; x += 6) p.vl(X + x, Y + 4, front - 9, hi[1]).vl(X + x + 1, Y + 4, front - 9, hi[1]).vl(X + x + 4, Y + 4, front - 9, hi[3]);
  p.rect(X, Y + front - 5, w, 5, 'iron1').hl(X, Y + front - 5, w, 'iron3').hl(X, Y + front - 1, w, 'black');
  for (const x of [0, w - 5]) p.rect(X + x, T, 5, h + front, 'iron2').vl(X + x, T, h + front, 'bone').vl(X + x + 4, T, h + front, 'iron0').rect(X + x + 1, T + 2, 2, 3, 'black').rect(X + x + 1, Y + front - 8, 2, 3, 'black').rect(X + x + 1, Y + 4, 2, 3, 'black');
  const label = 'C-07', lw = 34;
  if (w > 50) p.rect(X + (w >> 1) - lw / 2 - 2, Y + 9, lw + 1, 13, 'bone').hl(X + (w >> 1) - lw / 2 - 2, Y + 21, lw + 1, 'iron3').caps(X + (w >> 1) - lw / 2 + 1, Y + 12, label, 'iron0');
  for (let y = T; y < Y + front - 5; y++) for (let x = X + 5; x < X + w - 5; x++) { const n = noise(x, y * 0.7, 7, 37); if (n > 0.8) p.set(x, y, bayer(x, y, 9) ? 'amber0' : 'amber1'); }
  for (const [x, y] of [[X + 2, T + 2], [X + w - 4, T + 2], [X + 2, Y - 2], [X + w - 4, Y - 2]]) chainTo(x, y);
  p.rect(cx - 4, 1, 10, 6, 'iron2').hl(cx - 4, 1, 10, 'bone').hl(cx - 4, 6, 10, 'black').vl(cx, 0, 2, 'iron3').vl(cx + 1, 0, 2, 'iron1');
  return p.outline();
}
const RUST: Ramp = ['skin2', 'skin1', 'red1', 'red0'];

/** Loose, noisy rubbish scattered over a patch of floor. */
export function drawDebris(p: Px, x: number, y: number, w: number, h: number, style: 'glass' | 'scrap' | 'ice', seed: number): void {
  const at = (i: number, k: number): number => hash(i, k, seed), n = Math.floor(w * h / (style === 'scrap' ? 34 : style === 'glass' ? 30 : 40));
  const shapes = {
    scrap: [['.ww.', 'wiid', '.dd.'], ['wwwww', 'ddddd'], ['w...', 'iw..', '.iw.', '..dd'], ['.w.', 'wid', '.d.'], ['wiiiw', '.ddd.'], ['ww', 'id', 'id']],
    glass: [['w...', 'fw..', 'ffw.', 'mmmm'], ['..w', '.wf', 'wfm'], ['wwff', '.mm.'], ['w.', 'fw'], ['.w', 'wm'], ['wff', '.fm', '..m']],
    ice: [['.www.', 'wwffm', 'wfffm', '.mmm.'], ['.ww.', 'wffm', 'fmmm'], ['ww.', 'wfm', '.mm'], ['.wwww', 'wwffm', 'fffmm', '.mmm.'], ['ww', 'fm']],
  }[style];
  const key: Record<string, C> = style === 'scrap' ? { w: 'iron3', i: 'iron2', d: 'iron0' } : style === 'glass' ? { w: 'bone', f: 'frost', m: 'haze' } : { w: 'bone', f: 'frost', m: 'mist' };
  if (style === 'ice') for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = 1 - Math.hypot(i / w * 2 - 1, j / h * 2 - 1), v = noise(x + i, y + j, 6, seed) * 0.5 + e; if (e > 0 && bayer(x + i, y + j, Math.round((v - 0.3) * 14))) p.set(x + i, y + j, v > 0.95 ? 'frost' : 'mist'); }
  if (style === 'glass') for (let i = 0; i < n; i++) p.set(Math.floor(x + at(i, 7) * w), Math.floor(y + at(i, 8) * h), i % 2 ? 'mist' : 'frost');
  for (let i = 0; i < n; i++) {
    // Thick in the middle, thin at the edge, so the patch has a shape.
    const u = (at(i, 1) + at(i, 2)) / 2, v = (at(i, 3) + at(i, 4)) / 2, X = Math.floor(x + u * (w - 5)), Y = Math.floor(y + v * (h - 4)), s = shapes[Math.floor(at(i, 5) * shapes.length)];
    s.forEach((r, j) => { for (let q = 0; q < r.length; q++) if (r[q] !== '.') p.set(X + q + 1, Y + j + 1, 'black'); });
    p.art(X, Y, s, style === 'scrap' && at(i, 6) > 0.72 ? { w: 'skin2', i: 'amber1', d: 'amber0' } : key);
  }
}

export function addObjects(a: Atlas): void {
  const put = (name: string, w: number, h: number, draw: (p: Px) => void, outline = false): void => a.add(name, sprite(w, h, draw, outline));
  put('dot/amber', 1, 1, (p) => p.set(0, 0, 'amber2'));
  put('focus', 5, 5, (p) => p.hl(0, 0, 5, 'glow').vl(0, 0, 5, 'glow'));

  for (const l of LAMPS) {
    put(`lintel/${l}`, 40, 9, (p) => lintel(p, 40, l));
    for (const k of ['card1', 'card2', 'code'] as const) put(`reader/${k}/${l}`, 9, 13, (p) => reader(p, k, l));
    put(`lamp/${l}`, 7, 9, (p) => { p.rect(0, 0, 7, 8, 'iron1').hl(0, 0, 7, 'iron3').vl(6, 1, 7, 'iron0').hl(0, 8, 7, 'black').rect(2, 2, 3, 4, 'black').rect(3, 3, 1, 2, lampColours[l][1]); });
    for (const r of ROOM_IDS) { put(`leaf/${r}/${l}`, 16, 31, (p) => leaf(p, DOOR[r], l)); put(`slab/${r}/${l}`, 10, 64, (p) => slabTop(p, DOOR[r], l, false)); }
  }
  for (const r of ROOM_IDS) {
    put(`slabEnd/${r}`, 10, 32, (p) => slabEnd(p, DOOR[r]));
  }
  for (const s of ['shut', 'ajar', 'wide', 'eyes', 'blink'] as const) put(`locker/${s}`, 22, 37, (p) => locker(p, s), true);
  put('jamb', 5, 33, jamb);
  put('lintel/plain', 40, 9, (p) => { lintel(p, 40, 'off'); p.rect(10, 2, 20, 5, 'iron1').rect(12, 3, 16, 3, 'amber1').hl(12, 3, 16, 'skin2'); for (let x = 13; x < 27; x += 4) p.line(x, 5, x + 2, 3, 'black'); });
  for (let t = 0; t < 4; t++) put(`wheelDoor/${t}`, 32, 31, (p) => wheelDoor(p, t));
  put('slabManual', 10, 64, (p) => slabTop(p, IRON, 'off', true)); put('slabManualEnd', 10, 32, (p) => slabEnd(p, IRON));
  for (let t = 0; t < 4; t++) put(`sideWheel/${t}`, 5, 14, (p) => { p.rect(1, 0, 3, 14, 'amber1').vl(1, 0, 14, 'skin2').vl(3, 1, 13, 'amber0').hl(1, 3 + t * 2, 3, 'black').rect(3, 6, 2, 2, 'iron3'); });
  put('wedgeIn', 11, 8, (p) => p.art(1, 1, ['......ss.', '....ssaa.', '..ssaaaad', 'ssaaaaadd', 'ddddddddd'], { s: 'bone', a: 'skin2', d: 'amber1' }), true);

  for (const on of [0, 1]) put(`lift/leaf/${on}`, 32, 36, (p) => liftLeaf(p, on === 1));
  put('lift/head/dead', 80, 20, (p) => liftHead(p, 'dead', 0)); put('lift/head/here', 80, 20, (p) => liftHead(p, 'here', 0));
  for (let f = 0; f < 3; f++) { put(`lift/head/idle${f}`, 80, 20, (p) => liftHead(p, 'idle', f)); put(`lift/head/call${f}`, 80, 20, (p) => liftHead(p, 'call', f)); }
  put('lift/cabin', 64, 48, liftCabin);
  put('lift/post', 9, 48, (p) => { p.rect(0, 0, 9, 47, 'iron2').vl(0, 0, 47, 'white').vl(1, 0, 47, 'iron3').vl(7, 0, 47, 'iron1').vl(8, 0, 47, 'black').hl(0, 47, 9, 'black').rect(0, 41, 9, 6, 'iron1').hl(0, 41, 9, 'bone'); for (let y = 6; y < 40; y += 8) p.set(4, y, 'bone').set(4, y + 1, 'black'); });

  for (let f = 0; f < 8; f++) put(`panel/live${f}`, 25, 37, (p) => powerPanel(p, 'live', f), true);
  put('panel/dead', 25, 37, (p) => powerPanel(p, 'dead', 0), true); put('panel/spent', 25, 37, (p) => powerPanel(p, 'spent', 0), true);
  for (const k of ['laser', 'grid', 'pump'] as const) for (const f of [-1, 0, 1, 2, 3, 9]) put(`term/${k}/${f}`, 21, 36, (p) => terminal(p, k, f), true);
  for (const s of ['off', 'on0', 'on1', 'used', 'usedOff']) put(`crane/${s}`, 20, 34, (p) => craneSwitch(p, s !== 'off' && s !== 'usedOff', s.startsWith('used'), +s.slice(2) || 0), true);
  for (let t = 0; t < 4; t++) { put(`valve/shut${t}`, 20, 35, (p) => valve(p, t, false), true); put(`valve/open${t}`, 20, 35, (p) => valve(p, t, true), true); }
  for (const s of ['dead', 'wait', 'done'] as const) put(`reactor/${s}`, 30, 46, (p) => reactorSwitch(p, s, 0), true);
  for (const f of [0, 1]) put(`reactor/ready${f}`, 30, 46, (p) => reactorSwitch(p, 'ready', f), true);
  for (const s of ['dead', 'idle'] as const) put(`call/${s}`, 16, 34, (p) => liftButton(p, s, 0), true);
  for (let f = 0; f < 3; f++) { put(`call/ready${f}`, 16, 34, (p) => liftButton(p, 'ready', f), true); put(`call/called${f}`, 16, 34, (p) => liftButton(p, 'called', f), true); }

  const machine = (k: string, w: number, h: number, frames: number, draw: (p: Px, f: number, lit: boolean) => void): void => {
    put(`${k}/off`, w, h, (p) => draw(p, -1, false), true); put(`${k}/idle`, w, h, (p) => draw(p, -1, true), true);
    for (let f = 0; f < frames; f++) put(`${k}/run${f}`, w, h, (p) => draw(p, f, true), true);
  };
  machine('centrifuge', 34, 46, 8, centrifuge); machine('conveyor', 66, 32, 32, (p, f, l) => conveyor(p, Math.max(0, f), l)); machine('printer', 18, 32, 6, printer); machine('steam', 20, 52, 8, steamer);

  for (const [k, draw] of Object.entries(ITEMS)) put(`item/${k}`, 13, 11, draw, true);
  for (let f = 0; f < 4; f++) put(`spark/${f}`, 7, 7, (p) => { const c: C = f === 1 || f === 2 ? 'glow' : 'cyan'; if (f > 0) p.set(3, 3, 'white'); if (f === 1 || f === 3) p.dots(c, 2, 3, 4, 3, 3, 2, 3, 4); if (f === 2) p.dots(c, 1, 3, 2, 3, 4, 3, 5, 3, 3, 1, 3, 2, 3, 4, 3, 5); });
  put('bin', 20, 24, bin, true);
  for (const s of ['unread', 'blink', 'read'] as const) put(`log/${s}`, 14, 13, (p) => datapad(p, s), true);
  for (const s of ['empty', 'in', 'out', 'lift'] as const) put(`gurney/${s}`, 38, 30, (p) => gurney(p, s), true);
  for (let f = 0; f < 6; f++) { put(`duct/s${f}`, 20, 20, (p) => duct(p, f)); put(`duct/e${f}`, 12, 18, (p) => ductSide(p, f)); }
  for (const s of ['0', '1', 'off']) put(`laser/${s}`, 7, 19, (p) => laserPost(p, s !== 'off', +s || 0));
  for (const s of ['0', '1', 'off']) put(`laserEye/${s}`, 5, 12, (p) => { p.rect(0, 0, 5, 12, 'iron1').vl(0, 0, 12, 'iron3').hl(0, 0, 5, 'bone').hl(0, 11, 5, 'black').rect(1, 1, 3, 3, 'black').rect(1, 7, 3, 3, 'black').set(2, 2, s === 'off' ? 'iron2' : s === '1' ? 'red2' : 'red3').set(2, 8, s === 'off' ? 'iron2' : s === '1' ? 'red3' : 'red2'); });
  put('hatch/shut', 22, 24, (p) => hatch(p, false, 0)); for (const f of [0, 1]) put(`hatch/open${f}`, 22, 24, (p) => hatch(p, true, f));
}
