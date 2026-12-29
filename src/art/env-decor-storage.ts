// Storage racking, freight and lifting gear.
import { Px, Rng, bayer, noise, type C } from './env-px';
import { GREEN, PAINT, RED, STEEL, WOOD, box, drum, panel, sprite, type Ramp } from './env-kit';
import { placed, type AddDecor } from './decor';

/** Kraft board. No bright edges: a stack of cartons must read as mass, not as a row of outlines. */
const KRAFT: Ramp = ['skin2', 'skin1', 'amber1', 'amber0'];
function carton(p: Px, x: number, y: number, w: number, top: number, front: number, label: number): void {
  box(p, x, y, w, top, front, KRAFT);
  p.vl(x + (w >> 1), y, top + front, 'amber0').set(x + (w >> 1), y, 'skin1');
  if (label === 1 && w > 9 && front > 5) p.rect(x + w - 6, y + top + front - 4, 4, 2, 'iron3');
  if (label === 2 && w > 9 && front > 6) p.dots('amber0', x + 3, y + top + 3, x + 3, y + top + 4, x + 2, y + top + 4, x + 4, y + top + 4, x + 3, y + top + 5);
}
type Good = 'carton' | 'drum' | 'case' | 'bundle' | 'gap';
/** What each kind of shelf holds, so one stack can be told from the next. */
const STOCK: readonly (readonly Good[])[] = [
  ['carton', 'carton', 'carton', 'gap'], ['drum', 'drum', 'drum', 'gap'], ['bundle', 'bundle', 'carton', 'gap'], ['case', 'gap', 'gap'],
  ['case', 'case', 'drum'], ['carton', 'gap', 'gap', 'gap'], ['carton', 'drum', 'case', 'bundle', 'gap'],
];
/** Goods standing on a shelf with their base on row y, filling x0..x1. */
function goods(p: Px, rng: Rng, x0: number, x1: number, y: number, room: number, stock: readonly Good[]): void {
  let x = x0 + rng.int(0, 2);
  while (x < x1 - 5) {
    const k = rng.of(stock), left = x1 - x;
    if (k === 'carton') { const w = Math.min(left, rng.int(9, 16)), h = rng.int(5, room - 4); carton(p, x, y - h - 2, w, 2, h, rng.int(0, 2)); x += w + rng.int(0, 1); }
    else if (k === 'drum') { const w = Math.min(left, 9), r: Ramp = rng.of([STEEL, GREEN, RED]); drum(p, x, y - 11, w, 4, 11, r); p.hl(x, y - 5, w, r[3]); x += w + 1; }
    else if (k === 'case') { const w = Math.min(left, 12); box(p, x, y - 9, w, 2, 7, STEEL); p.rect(x + (w >> 1) - 1, y - 6, 3, 2, 'iron1').vl(x + 2, y - 7, 7, 'steel').vl(x + w - 3, y - 7, 7, 'steel'); x += w + 1; }
    else if (k === 'bundle') { const w = Math.min(left, 13), n = rng.int(2, 3); for (let j = 0; j < n; j++) p.rect(x, y - 3 - j * 3, w, 3, 'moss1').hl(x, y - 3 - j * 3, w, 'moss2').hl(x, y - 1 - j * 3, w, 'moss0').vl(x + 3, y - 3 - j * 3, 2, 'bone'); x += w + 1; }
    else x += rng.int(5, 11);
  }
}
/** A dust sheet over the upper decks of one bay. */
function tarp(p: Px, x: number, w: number): void {
  for (let i = 0; i < w; i++) {
    const f = (i * 3 + (i >> 2)) % 11, h = 27 + (f < 4 ? 2 : f < 7 ? 1 : 0), c: C = f < 2 ? 'haze' : f < 6 ? 'steel' : f < 9 ? 'slate' : 'navy';
    p.vl(x + i, 9, h, c).vl(x + i, 8 + ((i >> 2) % 2), 2, 'haze').set(x + i, 9 + h, 'black');
  }
  p.line(x, 25, x + w - 1, 22, 'navy').line(x, 24, x + w - 1, 21, 'steel');
}
function shelf(p: Px, v: number): void {
  const rng = new Rng(`shelf-${v}`), W = 64, stock = STOCK[v];
  p.rect(1, 12, W, 41, 'black');
  for (let x = 6; x < W - 2; x += 9) p.line(x, 13, x + 8, 50, 'coal');
  // Decks, back to front: underside shadow, goods, then the beam in front of their feet.
  for (const [i, y] of [[0, 22], [1, 36], [2, 50]]) {
    for (const x of [5, 36]) goods(p, rng, x, x + 25, y, i === 0 ? 16 : 12, stock);
    p.hl(4, y, W - 6, 'skin2').hl(4, y + 1, W - 6, 'amber1').hl(4, y + 2, W - 6, 'amber0');
    if (i < 2) p.shade(4, y + 3, W - 6, 2, 1);
    for (let x = 12; x < W - 8; x += 34) p.rect(x, y, 5, 2, 'iron3').hl(x + 1, y + 1, 3, 'iron1');
  }
  if (v === 3) tarp(p, 35, 26); else if (v === 6) tarp(p, 5, 27);
  for (const x of [1, 32, 61]) {
    p.vl(x, 9, 45, 'mist').vl(x + 1, 9, 45, 'haze').vl(x + 2, 9, 45, 'steel').vl(x + 3, 9, 45, 'navy').hl(x, 8, 4, 'frost');
    for (let y = 11; y < 53; y += 3) p.set(x + 1, y, 'navy');
    p.rect(x - 1, 53, 5, 1, 'iron1');
  }
}

const slats = (p: Px, x: number, y: number, w: number, h: number): void => {
  p.rect(x, y, w, h, 'amber1');
  for (let j = 0; j < h; j += 4) p.hl(x, y + j, w, 'skin2').hl(x, y + j + 3, w, 'amber0');
};
function crate(p: Px, v: number): void {
  if (v === 0) { // timber
    box(p, 1, 3, 15, 8, 14, WOOD);
    for (const y of [5, 8]) p.hl(2, y, 13, 'amber0');
    slats(p, 2, 12, 13, 12); p.vl(2, 11, 14, 'skin2').vl(3, 11, 14, 'amber1').vl(14, 11, 14, 'amber0').vl(13, 11, 14, 'amber1').line(4, 23, 12, 13, 'skin2').line(5, 23, 13, 13, 'amber0').hl(1, 24, 15, 'amber0');
    p.dots('iron3', 2, 12, 14, 12, 2, 23, 14, 23);
  } else if (v === 1) { // equipment case
    box(p, 1, 5, 15, 7, 12, STEEL);
    p.rect(3, 7, 11, 3, 'haze').hl(3, 7, 11, 'mist').vl(1, 5, 19, 'iron3').vl(15, 5, 19, 'iron1').hl(1, 16, 15, 'slate').hl(1, 17, 15, 'mist').rect(4, 15, 2, 4, 'bone').rect(11, 15, 2, 4, 'bone').set(4, 18, 'iron1').set(11, 18, 'iron1').rect(6, 20, 5, 2, 'red1');
  } else if (v === 2) { // folding plastic crate
    box(p, 1, 6, 15, 6, 11, STEEL); p.rect(3, 7, 11, 4, 'black').dots('iron3', 4, 9, 7, 8, 10, 10).rect(5, 8, 3, 2, 'iron2').rect(9, 7, 4, 3, 'skin1');
    for (let y = 14; y < 22; y += 3) for (let x = 3; x < 14; x += 3) p.rect(x, y, 2, 2, 'slate');
  } else { carton(p, 1, 6, 15, 7, 11, 1); p.line(8, 6, 3, 3, 'skin2').line(9, 6, 14, 3, 'skin2').hl(4, 4, 4, 'bone').hl(10, 4, 4, 'bone'); }
}
function crateStack(p: Px, v: number): void {
  const wood = (x: number, y: number, w: number, top: number, front: number): void => {
    box(p, x, y, w, top, front, WOOD); for (let j = 3; j < top; j += 3) p.hl(x + 1, y + j, w - 2, 'amber0');
    slats(p, x + 1, y + top + 1, w - 2, front - 2); p.vl(x + 1, y + top + 1, front - 2, 'skin2').vl(x + 2, y + top + 1, front - 2, 'amber1').vl(x + w - 2, y + top + 1, front - 2, 'amber0').hl(x, y + top + front - 1, w, 'amber0').dots('iron3', x + 1, y + top + 2, x + w - 2, y + top + 2);
  };
  if (v === 0) {
    wood(1, 21, 18, 10, 18); wood(18, 25, 15, 9, 15); wood(5, 2, 17, 9, 14); p.rect(9, 15, 8, 5, 'bone').hl(9, 19, 8, 'iron3').text(10, 16, 'B4', 'iron1');
    p.hl(6, 25, 16, 'amber0').shade(6, 26, 14, 2, 1, 8);
  } else {
    wood(1, 18, 32, 10, 21); p.line(3, 46, 15, 30, 'skin2').line(4, 46, 16, 30, 'amber0').line(30, 46, 18, 30, 'skin2').line(29, 46, 17, 30, 'amber0');
    box(p, 3, 5, 15, 6, 13, STEEL); p.hl(3, 16, 15, 'slate').rect(8, 15, 4, 3, 'iron1').hl(8, 15, 4, 'bone'); carton(p, 19, 9, 12, 5, 9, 2);
  }
}
function pallet(p: Px, v: number): void {
  const base = (): void => {
    box(p, 1, 30, 32, 14, 6, WOOD); for (let y = 33; y < 44; y += 4) p.hl(1, y, 32, 'amber0').hl(1, y + 1, 32, 'skin2');
    for (const x of [1, 14, 28]) p.rect(x, 45, 5, 5, 'amber1').vl(x, 45, 5, 'skin2').vl(x + 4, 45, 5, 'amber0');
    p.rect(6, 46, 8, 3, 'black').rect(19, 46, 9, 3, 'black').hl(1, 49, 32, 'amber0').hl(1, 44, 32, 'skin2').hl(1, 45, 32, 'amber1');
  };
  base();
  if (v === 0) { // sacks
    const sack = (x: number, y: number): void => { p.rect(x, y + 1, 15, 8, 'iron3').oval(x, y, 15, 6, 'bone').hl(x + 1, y + 8, 13, 'iron2').vl(x + 14, y + 2, 6, 'iron2').rect(x + 5, y + 4, 5, 3, 'teal1').hl(x + 1, y + 9, 13, 'iron1').dots('iron2', x + 1, y + 2, x + 13, y + 2); };
    for (const y of [34, 27]) { sack(2, y - (y === 27 ? 0 : 0)); sack(17, y); } sack(9, 19); sack(3, 13 + 7); sack(16, 14);
  } else if (v === 1) { // shrink-wrapped load, torn
    box(p, 3, 10, 28, 12, 22, STEEL);
    for (let x = 4; x < 30; x++) for (let y = 23; y < 43; y++) { const n = noise(x + y, y * 2, 7, 33); if (n > 0.62) p.set(x, y, bayer(x, y, 8) ? 'mist' : 'haze'); else if (n < 0.3) p.set(x, y, 'steel'); }
    p.line(4, 12, 29, 20, 'frost').line(3, 28, 30, 25, 'frost').line(3, 36, 30, 39, 'mist').rect(19, 28, 8, 10, 'skin1').hl(19, 28, 8, 'skin2').vl(19, 28, 10, 'mist').rect(6, 30, 8, 6, 'bone').hl(7, 32, 5, 'iron2').hl(7, 34, 4, 'iron2').hl(3, 43, 28, 'slate');
  } else { // empty, a strap and one tin left on it
    drum(p, 20, 24, 10, 5, 14, STEEL); p.hl(20, 31, 10, 'red1').hl(20, 32, 10, 'red1').line(3, 36, 15, 41, 'iron1').line(3, 35, 15, 40, 'iron3');
  }
}
function forklift(p: Px): void {
  // Seen from its front left: mast and forks on the left, cage and counterweight on the right.
  p.rect(1, 43, 13, 2, 'iron3').hl(1, 45, 13, 'iron1').rect(3, 39, 11, 2, 'iron2').hl(3, 41, 11, 'iron0');
  p.rect(12, 26, 22, 15, 'amber1').hl(12, 26, 22, 'skin2').hl(12, 33, 22, 'amber0').vl(12, 26, 15, 'skin2').vl(33, 27, 14, 'amber0').rect(27, 22, 8, 19, 'iron1').hl(27, 22, 8, 'iron3').vl(27, 22, 19, 'iron2').vl(34, 23, 18, 'iron0').hl(28, 30, 6, 'iron0').hl(28, 35, 6, 'iron0');
  p.rect(16, 35, 9, 4, 'coal'); for (let i = 0; i < 9; i += 3) p.line(16 + i, 38, 18 + i, 35, 'skin2');
  // Cage
  p.vl(14, 7, 20, 'iron1').vl(15, 7, 20, 'iron3').vl(29, 7, 16, 'iron1').vl(30, 7, 16, 'iron2').rect(12, 3, 22, 5, 'iron1').hl(12, 3, 22, 'iron3').hl(12, 7, 22, 'iron0'); for (let x = 15; x < 32; x += 4) p.vl(x, 4, 3, 'black');
  p.rect(20, 17, 8, 6, 'iron0').hl(20, 17, 8, 'iron2').rect(19, 22, 9, 4, 'iron1').hl(19, 22, 9, 'iron2').line(17, 25, 19, 19, 'iron3').hl(16, 19, 5, 'iron2');
  // Mast
  p.vl(7, 5, 38, 'iron3').vl(8, 5, 38, 'iron1').vl(11, 5, 38, 'iron3').vl(12, 5, 38, 'iron0').rect(9, 5, 2, 36, 'black'); for (let y = 8; y < 40; y += 3) p.set(9, y, 'iron2').set(10, y + 1, 'iron1'); p.hl(6, 5, 8, 'bone').rect(5, 30, 9, 3, 'iron2').hl(5, 30, 9, 'iron3').vl(5, 33, 9, 'iron2').vl(6, 33, 9, 'iron0');
  for (const x of [13, 25]) { p.oval(x, 37, 10, 10, 'iron0').ring(x, 37, 10, 10, 'black').oval(x + 3, 40, 4, 4, 'iron3').set(x + 4, 41, 'iron1').hl(x + 3, 37, 4, 'iron2'); }
}
function barrel(p: Px, v: number): void {
  const r: Ramp = [STEEL, RED, PAINT][v];
  drum(p, 1, 2, 14, 6, 21, r);
  for (const y of [8, 15]) for (let i = 1; i < 13; i++) { const s = Math.round(2 * Math.sqrt(Math.max(0, 1 - ((i - 6.5) / 7) ** 2))); p.set(1 + i, y + s, r[0]).set(1 + i, y + 1 + s, r[3]); }
  p.oval(3, 3, 10, 4, r[2]).dots('iron0', 5, 5).dots(r[0], 10, 4);
  if (v === 0) p.rect(5, 12, 6, 4, 'bone').hl(6, 13, 4, 'iron1').set(6, 14, 'iron1');
  else if (v === 1) { p.rect(5, 12, 6, 5, 'bone').rect(6, 13, 4, 3, 'black').set(7, 14, 'bone'); } else p.vl(9, 5, 12, 'amber0').set(9, 18, 'amber0');
}
function chain(p: Px, v: number): void {
  const len = v ? 26 : 38;
  for (let y = 0; y < len; y++) { const q = y % 4; if (q < 3) { p.set(4, y, q === 0 ? 'iron3' : 'iron2').set(6, y, 'iron1'); if (q !== 1) p.set(5, y, q === 0 ? 'bone' : 'iron1'); } else p.set(5, y, 'iron3'); }
  p.art(1, len, ['...iii...', '...ibd...', '....b....', '....bd...', '.b...bd..', '.bd..bd..', '.ibbbid..', '..iddd...'], { i: 'iron2', b: 'iron3', d: 'iron0' });
}
function freezer(p: Px, v: number, on: boolean): void {
  box(p, 1, 2, 32, 6, 33, STEEL);
  for (const x of [2, 17]) { panel(p, x, 10, 15, 24, STEEL); p.rect(x + 2, 12, 11, 14, 'slate').frame(x + 2, 12, 11, 14, 'steel'); for (const y of [17, 22]) p.hl(x + 3, y, 9, 'haze'); p.rect(x + 4, 14, 3, 3, 'mist').rect(x + 8, 18, 3, 4, v ? 'red1' : 'moss2').rect(x + 4, 19, 2, 3, 'frost'); }
  p.vl(15, 18, 7, 'bone').vl(18, 18, 7, 'bone').vl(16, 18, 7, 'slate').vl(19, 18, 7, 'slate');
  // Frost creeping in from the edges
  for (let y = 2; y < 35; y++) for (let x = 1; x < 33; x++) {
    const e = Math.min(Math.abs(x - 2), Math.abs(x - 32), Math.abs(x - 17), y < 12 ? y : 99), n = noise(x, y, 5, 50 + v) + 0.35 - e * 0.09 + (y > 28 ? 0.12 : 0);
    if (n > 0.95) p.set(x, y, 'bone'); else if (n > 0.78 && bayer(x, y, 10)) p.set(x, y, 'frost');
  }
  p.rect(24, 5, 7, 3, 'black').dots(on ? 'cyan' : 'iron1', 25, 6, 27, 6).dots(on ? 'glow' : 'iron1', 29, 6);
  for (const x of [4, 9, 20, 27]) p.vl(x, 35, 2 + (x % 3), 'frost').set(x, 35, 'bone');
  p.hl(1, 34, 32, 'slate');
}
function icePile(p: Px, v: number): void {
  p.art(1, 1, v ? [
    '...........ff.................', '.....fw...fwwm......f.........', '....fwwm.fwwwmm...fwwm........', '...fwwmmmfwwmmmh.fwwwmm..fw...', '..fwwmmmhfmmmmhhfwwmmmmhfwwm..', '.fmmmmmhhhmmmhhfmmmmmhhhmmmmh.', '.hmmmhhh.hhhhh.hhmmmhhh.hmmhh.', '..hhhh...........hhhh....hhh..',
  ] : [
    '..................fw..........', '.......ff........fwwm.........', '..f...fwwm......fwwwmm...ff...', '.fwm.fwwwmmh..ffwwmmmmh.fwwm..', 'fwwmmfwwmmmhhfwwfmmmmhhfwwmmh.', 'fmmmhhmmmmmhhmmmmmmmhhhmmmmhh.', '.hhhh.hhmmhh.hhmmmhhh..hhmhh..', '........hh.....hhh........h...',
  ], { f: 'frost', w: 'bone', m: 'mist', h: 'haze' });
  p.dots('frost', 2, 11, 9, 12, 18, 11, 27, 12).dots('mist', 3, 11, 24, 11, 13, 11);
  p.outline('steel');
}
function craneRail(p: Px): void {
  p.rect(0, 0, 64, 3, 'iron2').hl(0, 0, 64, 'iron3').rect(0, 3, 64, 5, 'amber1').hl(0, 3, 64, 'amber0').hl(0, 7, 64, 'amber0').rect(0, 8, 64, 3, 'iron1').hl(0, 8, 64, 'iron2').hl(0, 11, 64, 'black');
  for (let x = 4; x < 64; x += 16) p.dots('iron3', x, 1, x, 9).dots('black', x + 1, 1, x + 1, 9).vl(x + 8, 3, 5, 'amber0').vl(x + 7, 4, 3, 'skin2');
}

export function storageDecor(add: AddDecor): void {
  const shelves = STOCK.map((_, v) => sprite(66, 55, (p) => shelf(p, v)));
  for (const px of [shelves[4], shelves[0]]) add('shelf', px);
  // No two neighbours in the Loading Bay hold the same thing.
  const bay = [[13, 23, 0], [17, 23, 6], [25, 23, 1], [35, 23, 2], [39, 23, 5], [13, 27, 5], [20, 27, 4], [24, 27, 0], [33, 27, 3], [37, 27, 1], [17, 19, 2]].map(([x, y, v]) => [x, y, shelves[v]] as const);
  for (const px of placed('shelf', shelves[6], bay)) add('shelf', px, { only: 'storage' });
  for (const v of [0, 1, 2, 3]) add('crate', sprite(17, 26, (p) => crate(p, v)));
  for (const v of [0, 1]) add('crateStack', sprite(34, 51, (p) => crateStack(p, v)));
  for (const v of [0, 1, 2]) add('pallet', sprite(34, 51, (p) => pallet(p, v)));
  add('forklift', sprite(37, 49, forklift));
  for (const v of [0, 1, 2]) add('barrel', sprite(16, 24, (p) => barrel(p, v)));
  for (const v of [0, 1]) add('chain', sprite(11, 47, (p) => chain(p, v)));
  for (const v of [0, 1]) add('freezer', sprite(34, 40, (p) => freezer(p, v, false)), { on: [sprite(34, 40, (p) => freezer(p, v, true))], fps: 1 });
  for (const v of [0, 1]) add('icePile', sprite(32, 14, (p) => icePile(p, v), false));
  add('craneRail', sprite(64, 12, craneRail, false));
}
