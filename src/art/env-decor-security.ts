// Security, reactor and lift lobby pieces.
import { Px, bayer, hash, noise, type C } from './env-px';
import { BLUE, CONCRETE, DARK, ENAMEL, IRON, NAVY, RED, STEEL, box, drum, screen, sprite } from './env-kit';
import { placed, type AddDecor } from './decor';

function consoleDesk(p: Px, v: number, f: number): void {
  const on = f >= 0;
  // Hood with three displays, sloped key deck, dark kick panel.
  p.rect(1, 1, 48, 17, 'slate').hl(1, 1, 48, 'haze').hl(1, 2, 48, 'steel').vl(1, 1, 17, 'steel').vl(48, 2, 16, 'navy');
  for (let i = 0; i < 3; i++) {
    const x = 3 + i * 15;
    p.frame(x, 4, 14, 12, 'black'); screen(p, x + 1, 5, 12, 10, on);
    if (!on) continue;
    const kind = (i + v) % 3;
    if (kind === 0) { for (let j = 0; j < 4; j++) p.hl(x + 2, 6 + j * 2, 4 + ((j * 3 + f) % 6), j === f % 4 ? 'glow' : 'cyan'); }
    else if (kind === 1) { p.frame(x + 3, 7, 7, 6, 'teal1').vl(x + 6, 7, 6, 'teal1').hl(x + 3, 10, 4, 'teal1').set(x + 4 + (f % 4), 11, 'glow').set(x + 8, 8, 'cyan'); }
    else for (let q = 0; q < 10; q++) p.vl(x + 2 + q, 13 - Math.floor(hash(q, f + v, 3) * 6), 1 + Math.floor(hash(q, f + v, 3) * 6), 'cyan').set(x + 2 + q, 13 - Math.floor(hash(q, f + v, 3) * 6), 'glow');
  }
  p.rect(1, 18, 48, 9, 'steel').hl(1, 18, 48, 'navy').hl(1, 19, 48, 'haze').hl(1, 26, 48, 'mist');
  for (const x of [4, 19, 34]) { p.rect(x, 20, 12, 5, 'navy'); for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) p.hl(x + 1 + i * 2, 21 + j * 2, 1, 'mist'); }
  p.dots(on ? 'glow' : 'iron2', 17, 21).dots(on ? 'cyan' : 'iron2', 17, 24, 32, 21).dots(on ? 'amber3' : 'iron2', 32, 24).rect(46, 21, 2, 4, 'red1');
  p.rect(1, 27, 48, 10, 'navy').hl(1, 27, 48, 'black').vl(1, 27, 10, 'slate').vl(17, 28, 9, 'coal').vl(32, 28, 9, 'coal').hl(1, 36, 48, 'coal');
  for (const x of [5, 36]) for (let j = 0; j < 3; j++) p.hl(x, 30 + j * 2, 8, 'black');
  p.rect(23, 29, 5, 4, 'slate').hl(23, 29, 5, 'steel');
}
function serverRack(p: Px, v: number, f: number): void {
  const on = f >= 0;
  box(p, 1, 1, 15, 5, 34, NAVY);
  p.rect(2, 8, 13, 30, 'black').frame(2, 8, 13, 30, 'coal');
  for (let u = 0; u < 7; u++) {
    const y = 9 + u * 4, r = hash(u, v, 21);
    if (r < 0.14) continue;
    p.rect(3, y, 11, 3, 'slate').hl(3, y, 11, 'steel').hl(3, y + 2, 11, 'navy');
    if (r < 0.5) p.hl(4, y + 1, 5, 'black'); else p.dots('black', 4, y + 1, 6, y + 1, 8, y + 1);
    for (let q = 0; q < 2; q++) p.set(11 + q, y + 1, on && hash(u * 2 + q, f, 22 + v) > 0.4 ? (q ? 'glow' : 'cyan') : 'iron1');
  }
  if (v === 1) p.line(3, 20, 6, 30, 'teal1').line(6, 30, 5, 37, 'teal1').line(5, 18, 9, 27, 'amber1').line(9, 27, 9, 37, 'amber1');
  p.vl(13, 9, 28, 'coal').hl(1, 39, 15, 'coal');
}

/** Straight pieces and corners for things that join: `mask` is N1 E2 S4 W8. */
const across = (mask: number): boolean => (mask & 10) > 0 || (mask & 5) === 0;
const along = (mask: number): boolean => (mask & 5) > 0;

function glassWall(p: Px, mask: number): void { // 16 wide, 32 tall, footprint is the lower half
  if (along(mask)) { // pane seen edge-on
    const y0 = mask & 1 ? 0 : 6;
    p.rect(6, y0, 4, 32 - y0, 'haze').vl(6, y0, 32 - y0, 'frost').vl(9, y0, 32 - y0, 'slate').vl(7, y0, 32 - y0, 'mist');
    if (!(mask & 4)) { p.rect(5, 12, 6, 19, 'steel').vl(5, 12, 19, 'mist').vl(10, 12, 19, 'navy').vl(7, 14, 14, 'haze').hl(5, 12, 6, 'bone').hl(5, 30, 6, 'navy'); }
    if (!across(mask)) return;
  }
  const x0 = mask & 8 || along(mask) && mask & 8 ? 0 : along(mask) ? 6 : 0, x1 = mask & 2 ? 16 : along(mask) ? 10 : 16;
  const w = x1 - x0;
  p.rect(x0, 2, w, 3, 'steel').hl(x0, 1, w, 'mist').hl(x0, 4, w, 'navy').rect(x0, 26, w, 5, 'steel').hl(x0, 26, w, 'haze').hl(x0, 30, w, 'navy').hl(x0, 31, w, 'ink');
  // Clear glass: only the streaks of reflection are drawn, the room shows through.
  for (let x = x0; x < x1; x++) for (let y = 5; y < 26; y++) {
    const s = x + y;
    if (s > 17 && s < 21) p.set(x, y, bayer(x, y, 11) ? 'mist' : null); else if (s === 23) p.set(x, y, 'haze'); else if (s > 30 && s < 33 && bayer(x, y, 7)) p.set(x, y, 'haze'); else if (bayer(x, y, 2)) p.set(x, y, 'steel');
  }
  if (!(mask & 8)) p.vl(x0, 1, 30, 'mist').vl(x0 + 1, 2, 29, 'steel').vl(x0 + 2, 5, 21, 'navy');
  if (!(mask & 2)) p.vl(x1 - 1, 1, 30, 'navy').vl(x1 - 2, 2, 29, 'steel').vl(x1 - 3, 5, 21, 'mist');
}
function cage(p: Px, mask: number): void {
  const mesh = (x0: number, w: number): void => {
    for (let x = x0; x < x0 + w; x++) for (let y = 4; y < 29; y++) { const a = (x + y) % 6, b = (x - y + 60) % 6; if (a === 0) p.set(x, y, 'iron3'); else if (b === 0) p.set(x, y, 'iron2'); }
    p.rect(x0, 2, w, 2, 'iron2').hl(x0, 1, w, 'bone').hl(x0, 3, w, 'iron0').rect(x0, 28, w, 2, 'iron2').hl(x0, 28, w, 'iron3').hl(x0, 30, w, 'iron0').hl(x0, 15, w, 'iron2').hl(x0, 16, w, 'iron0');
  };
  const post = (x: number, y0: number): void => { p.vl(x, y0, 31 - y0, 'bone').vl(x + 1, y0, 31 - y0, 'iron3').vl(x + 2, y0, 31 - y0, 'iron1').hl(x - 1, 30, 5, 'iron1').hl(x - 1, 31, 5, 'black').hl(x, y0, 3, 'bone'); };
  if (along(mask)) {
    p.vl(6, 0, 32, 'iron3').vl(7, 0, 32, 'bone').vl(8, 0, 32, 'iron2').vl(9, 0, 32, 'iron0');
    for (let y = 1; y < 32; y += 4) p.set(7, y, 'iron1').set(8, y + 1, 'iron1');
    if (mask & 8) mesh(0, 8);
    if (mask & 2) mesh(8, 8);
    if (!(mask & 4) || mask & 10) post(7, 0);
    return;
  }
  mesh(0, 16);
  if (!(mask & 8)) post(0, 0);
  if (!(mask & 2)) post(13, 0);
}
/** A gate post with one glass paddle across the way. */
function turnstile(p: Px): void {
  p.rect(9, 7, 9, 11, 'navy').frame(9, 7, 9, 11, 'haze').hl(9, 6, 9, 'bone').vl(17, 7, 11, 'steel').line(10, 14, 15, 9, 'steel').line(10, 16, 16, 10, 'haze').rect(10, 18, 7, 1, 'iron1');
  p.rect(7, 9, 3, 2, 'iron3').rect(7, 14, 3, 2, 'iron3').hl(7, 10, 3, 'iron1').hl(7, 15, 3, 'iron1');
  box(p, 1, 3, 7, 5, 14, STEEL); p.rect(2, 4, 5, 3, 'black').hl(3, 5, 3, 'red1').rect(3, 11, 3, 6, 'slate').hl(3, 11, 3, 'navy').hl(1, 21, 7, 'slate');
}
function gunLocker(p: Px, v: number): void {
  box(p, 1, 1, 32, 5, 34, DARK);
  p.rect(3, 9, 28, 23, 'black').frame(3, 9, 28, 23, 'iron0');
  const baton = (x: number): void => { p.vl(x, 13, 16, 'iron2').vl(x + 1, 13, 16, 'iron0').rect(x - 1, 24, 4, 2, 'iron1').set(x, 13, 'iron3').hl(x, 27, 2, 'iron3'); };
  const rifle = (x: number): void => { p.vl(x + 1, 11, 11, 'iron3').vl(x + 2, 14, 10, 'iron1').rect(x, 20, 4, 7, 'iron1').vl(x, 20, 7, 'iron2').rect(x + 1, 26, 3, 5, 'skin1').vl(x + 1, 26, 5, 'skin2').hl(x + 3, 22, 2, 'iron2'); };
  if (v === 0) { rifle(5); rifle(11); baton(25); baton(28); p.rect(17, 24, 5, 7, 'steel').hl(17, 24, 5, 'haze').rect(18, 26, 3, 3, 'navy'); }
  else { rifle(11); baton(22); p.dots('iron2', 6, 12, 18, 12, 27, 12).rect(5, 28, 4, 3, 'iron1'); }
  for (let y = 10; y < 31; y++) for (let x = 4; x < 30; x++) if ((x + y) % 5 === 0 && (x - y + 50) % 5 !== 0 && bayer(x, y, 10)) p.set(x, y, 'iron1');
  p.vl(16, 8, 25, 'iron2').vl(17, 8, 25, 'iron0').rect(14, 19, 7, 4, 'iron2').hl(14, 19, 7, 'bone').set(17, 21, 'black').rect(4, 34, 26, 3, 'iron1').hl(4, 34, 26, 'iron2').hl(1, 39, 32, 'iron0');
}

// ------------------------------------------------------------------ reactor

function pump(p: Px, f: number): void {
  // Bed plate, volute with outlet pipe on the left, finned motor on the right.
  box(p, 1, 36, 48, 8, 6, DARK); for (const x of [3, 14, 34, 45]) p.set(x, 38, 'bone').set(x, 39, 'black');
  p.rect(6, 1, 10, 22, 'amber1').vl(6, 1, 22, 'amber0').vl(7, 1, 22, 'skin2').vl(8, 1, 22, 'skin2').vl(14, 1, 22, 'amber0').vl(15, 1, 22, 'amber0');
  for (const y of [1, 14]) p.rect(4, y, 14, 4, 'iron2').hl(4, y, 14, 'bone').hl(4, y + 3, 14, 'iron0').dots('iron0', 6, y + 1, 11, y + 1, 15, y + 1);
  p.oval(2, 17, 22, 23, 'iron2').ring(2, 17, 22, 23, 'iron0').oval(4, 18, 17, 18, 'iron3').oval(5, 20, 17, 17, 'iron2').oval(7, 22, 11, 12, 'iron1').ring(7, 22, 11, 12, 'iron3').oval(10, 25, 5, 6, 'iron0').dots('bone', 11, 26).dots('iron0', 6, 24, 19, 24, 6, 33, 18, 33, 12, 19, 12, 37);
  p.rect(23, 25, 5, 7, 'iron3').hl(23, 25, 5, 'bone').hl(23, 31, 5, 'iron1').vl(24 + (f & 1), 25, 7, 'iron1').vl(26 + (f & 1), 25, 7, 'iron1');
  p.rect(27, 15, 20, 23, 'steel'); for (let y = 16; y < 37; y += 3) p.hl(28, y, 18, y < 24 ? 'mist' : 'haze').hl(28, y + 1, 18, 'steel').hl(28, y + 2, 18, 'slate');
  p.vl(27, 15, 23, 'haze').rect(44, 14, 4, 25, 'slate').vl(44, 14, 25, 'steel').vl(47, 15, 24, 'navy').hl(44, 14, 4, 'haze').hl(27, 15, 17, 'frost');
  p.rect(31, 8, 11, 8, 'iron2').hl(31, 8, 11, 'bone').vl(41, 9, 7, 'iron0').vl(31, 8, 8, 'iron3').rect(33, 10, 4, 3, f >= 0 ? 'teal0' : 'black').dots(f >= 0 ? 'glow' : 'iron1', 39, 11).dots(f >= 0 && f % 2 ? 'cyan' : 'iron1', 39, 13).line(42, 11, 46, 6, 'iron1').line(46, 6, 48, 6, 'iron1');
  if (f >= 0) p.set(33 + f, 11, 'cyan');
  for (let y = 24; y < 40; y++) for (let x = 2; x < 26; x++) if (p.has(x, y) && noise(x, y, 4, 88) > 0.76) p.set(x, y, bayer(x, y, 8) ? 'amber1' : 'amber0');
}
function coolantTank(p: Px, f: number): void {
  for (const x of [4, 25]) p.rect(x, 38, 5, 11, 'iron1').vl(x, 38, 11, 'iron3').hl(x - 1, 48, 7, 'iron0');
  drum(p, 2, 4, 30, 10, 38, STEEL);
  for (const y of [14, 29]) for (let i = 0; i < 30; i++) { const s = Math.round(4 * Math.sqrt(Math.max(0, 1 - ((i - 14.5) / 15) ** 2))); p.set(2 + i, y + s, 'frost').set(2 + i, y + 1 + s, 'steel').set(2 + i, y + 2 + s, 'haze'); if (i % 6 === 3) p.set(2 + i, y + 1 + s, 'bone'); }
  p.oval(5, 5, 24, 7, 'haze').oval(12, 4, 10, 5, 'iron2').hl(13, 4, 8, 'bone').rect(15, 0, 4, 6, 'iron3').vl(18, 0, 6, 'iron1').hl(13, 0, 8, 'red1').hl(13, 1, 8, 'red0');
  p.rect(13, 21, 5, 12, 'black').frame(13, 21, 5, 12, 'iron3').rect(14, 25 + (f >= 0 ? f % 2 : 3), 3, 8 - (f >= 0 ? f % 2 : 3), f >= 0 ? 'cyan' : 'teal0').hl(14, 25 + (f >= 0 ? f % 2 : 3), 3, f >= 0 ? 'glow' : 'teal1');
  p.rect(20, 23, 8, 6, 'bone').frame(20, 23, 8, 6, 'iron3').line(22, 27, 24, 24, 'teal1').hl(23, 26, 4, 'teal1');
  for (let y = 36; y < 47; y++) for (let x = 2; x < 32; x++) if (p.has(x, y)) { const n = noise(x, y, 4, 89) + (y - 36) * 0.05; if (n > 0.86) p.set(x, y, 'bone'); else if (n > 0.68 && bayer(x, y, 9)) p.set(x, y, 'frost'); }
  p.rect(29, 32, 4, 5, 'iron2').hl(29, 32, 4, 'bone').vl(32, 33, 12, 'iron2').vl(33, 33, 12, 'iron0');
}
function railing(p: Px, mask: number): void { // 16 wide, 26 tall
  const post = (x: number): void => { p.vl(x, 4, 20, 'skin2').vl(x + 1, 4, 20, 'amber1').vl(x + 2, 5, 19, 'amber0').hl(x - 1, 23, 5, 'iron1').hl(x - 1, 24, 5, 'black').hl(x, 3, 3, 'bone'); };
  if (along(mask)) {
    p.vl(6, mask & 1 ? 0 : 3, mask & 4 ? 26 : 10, 'skin2').vl(7, mask & 1 ? 0 : 3, mask & 4 ? 26 : 10, 'amber1').vl(8, mask & 1 ? 0 : 3, mask & 4 ? 26 : 10, 'amber0');
    if (mask & 8) { p.hl(0, 5, 7, 'skin2').hl(0, 6, 7, 'amber1').hl(0, 13, 7, 'amber1').hl(0, 14, 7, 'amber0'); }
    if (mask & 2) { p.hl(8, 5, 8, 'skin2').hl(8, 6, 8, 'amber1').hl(8, 13, 8, 'amber1').hl(8, 14, 8, 'amber0'); }
    post(6);
    return;
  }
  if (!mask) { // on its own: a crash barrier, not a scrap of rail that could pass for a chair
    for (const x of [2, 11]) p.rect(x, 5, 3, 19, 'iron2').vl(x, 5, 19, 'iron3').vl(x + 2, 5, 19, 'iron0').hl(x - 1, 23, 5, 'iron1').hl(x - 1, 24, 5, 'black');
    for (let y = 8; y < 16; y++) for (let x = 0; x < 16; x++) p.set(x, y, (x + y) % 8 < 4 ? (y === 8 ? 'skin2' : 'amber1') : 'iron0');
    p.hl(0, 7, 16, 'iron3').hl(0, 16, 16, 'black').vl(15, 8, 8, 'amber0');
    return;
  }
  const x0 = mask & 8 ? 0 : 2, x1 = mask & 2 ? 16 : 14;
  p.hl(x0, 4, x1 - x0, 'skin2').hl(x0, 5, x1 - x0, 'amber1').hl(x0, 6, x1 - x0, 'amber0').hl(x0, 13, x1 - x0, 'amber1').hl(x0, 14, x1 - x0, 'amber0').rect(x0, 20, x1 - x0, 2, 'amber1').hl(x0, 21, x1 - x0, 'amber0');
  if (!(mask & 8)) post(2); else if (mask & 2) post(7);
  if (!(mask & 2)) post(12);
}
function coolantChannel(p: Px, mask: number, f: number): void {
  p.rect(0, 0, 16, 16, 'teal0');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const flow = mask & 10 ? [x - f * 4, y] : [x, y - f * 4], n = Math.sin((flow[0] * 2 + flow[1]) * Math.PI / 8) + Math.sin((flow[1] * 3 - flow[0]) * Math.PI / 8);
    if (n > 1.45) p.set(x, y, 'haze'); else if (n > 0.7) p.set(x, y, 'teal1'); else if (n < -1.5) p.set(x, y, 'navy');
  }
  if (!(mask & 1)) p.hl(0, 0, 16, 'iron2').hl(0, 1, 16, 'iron3').rect(0, 2, 16, 4, 'iron1').hl(0, 5, 16, 'iron0').hl(0, 6, 16, 'black');
  if (!(mask & 4)) p.hl(0, 15, 16, 'iron2').hl(0, 14, 16, 'bone').hl(0, 13, 16, 'black');
  if (!(mask & 8)) p.vl(0, 0, 16, 'iron2').vl(1, 0, 16, 'iron3').vl(2, 0, 16, 'iron0').vl(3, 2, 12, 'black');
  if (!(mask & 2)) p.vl(15, 0, 16, 'iron2').vl(14, 0, 16, 'iron3').vl(13, 0, 16, 'iron0');
}
function pipeStack(p: Px, v: number): void {
  const pipe = (x: number, w: number, y0: number, y1: number, r: readonly C[]): void => { for (let i = 0; i < w; i++) p.vl(x + i, y0, y1 - y0, r[Math.min(3, Math.floor((i / w) * 4))]); };
  pipe(9, 6, 0, 44, ['steel', 'mist', 'haze', 'slate']); pipe(2, 7, 4, 49, ['amber0', 'skin2', 'amber1', 'amber0']); if (v) pipe(5, 5, 10, 50, ['iron1', 'bone', 'iron3', 'iron1']);
  for (const [x, w, y] of v ? [[1, 9, 14], [8, 8, 8], [4, 7, 24], [1, 9, 40]] : [[1, 9, 10], [8, 8, 18], [1, 9, 30], [8, 8, 36]]) p.rect(x, y, w, 4, 'iron2').hl(x, y, w, 'bone').hl(x, y + 3, w, 'iron0').dots('iron0', x + 2, y + 1, x + w - 2, y + 1);
  if (!v) p.oval(0, 19, 9, 9, 'red1').oval(2, 21, 5, 5, 'iron1').ring(0, 19, 9, 9, 'red1').hl(2, 19, 4, 'skin1').vl(4, 19, 9, 'red1').hl(0, 23, 9, 'red1').rect(3, 22, 3, 3, 'iron3');
  p.rect(0, 47, 16, 4, 'iron1').hl(0, 47, 16, 'iron3').hl(0, 50, 16, 'iron0');
}

/** The heart of the site: a caged vessel on a ringed pit. f: -1 cold, 0..7 turning; hot = after the restart. */
export function coreVessel(p: Px, f: number, hot: boolean): void {
  const cx = 52, on = f >= 0;
  // Pit rim and coolant moat
  p.oval(1, 62, 102, 56, 'iron1').ring(1, 62, 102, 56, 'iron3').oval(4, 64, 96, 51, 'iron2').ring(4, 64, 96, 51, 'bone').oval(9, 67, 86, 45, 'iron0').oval(11, 69, 82, 42, 'teal0');
  for (let y = 69; y < 112; y++) for (let x = 11; x < 93; x++) if (p.get(x, y) === 'teal0') {
    const n = noise(x + (on ? f * 2 : 0), y * 2, 6, 61); if (n > 0.7) p.set(x, y, 'teal1'); else if (n > 0.62 && hot && bayer(x, y, 8)) p.set(x, y, 'cyan'); else if (n < 0.25) p.set(x, y, 'navy');
  }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * 46.5), y = Math.round(89.5 + Math.sin(a) * 24); p.rect(x - 1, y, 2, 2, 'iron0').set(x - 1, y, 'iron3'); }
  // Plinth
  p.oval(20, 72, 64, 34, 'iron0').rect(22, 78, 60, 12, 'iron1').oval(22, 74, 60, 30, 'iron1').oval(22, 70, 60, 30, 'iron2').ring(22, 70, 60, 30, 'iron3');
  // Vessel body: a tall drum with a domed head
  const L = 28, R = 76, W = R - L;
  for (let i = 0; i <= W; i++) {
    const t = i / W, u = t * 2 - 1, k = Math.sqrt(Math.max(0, 1 - u * u)), sag = Math.round(9 * k), dome = Math.round(17 * k);
    const c: C = t < 0.05 ? 'steel' : t < 0.14 ? 'haze' : t < 0.24 ? 'mist' : t < 0.3 ? 'frost' : t < 0.4 ? 'mist' : t < 0.62 ? 'haze' : t < 0.86 ? 'steel' : 'slate';
    p.vl(L + i, 26 - dome, 56 + dome + sag, c);
    for (const [y, d] of [[26, 0], [56, 1], [78, 0]]) p.vl(L + i, y + sag, 4, d ? 'iron2' : 'iron1').set(L + i, y + sag, 'iron3').set(L + i, y + sag + 3, 'black');
    if (i % 5 === 2) for (const y of [27, 57, 79]) p.set(L + i, y + sag, 'bone');
  }
  // Viewing slots in the rotating shield
  const slots = 10, turn = on ? f / 8 : 0;
  for (let i = 0; i <= W; i++) {
    const u = (i / W) * 2 - 1, k = Math.sqrt(Math.max(0, 1 - u * u)), a = Math.asin(Math.max(-1, Math.min(1, u))) / Math.PI + 0.5, q = ((a * slots / 2 + turn) % 1 + 1) % 1, sag = Math.round(9 * k);
    const open = q > 0.42 && k > 0.2;
    for (let y = 33; y < 53; y++) {
      const e = y === 33 || y === 52;
      p.set(L + i, y + sag, open ? (e ? 'iron0' : !on ? 'black' : hot ? (y > 40 && y < 46 ? 'white' : 'glow') : y > 37 && y < 48 ? 'cyan' : 'teal1') : q < 0.05 ? 'iron3' : e ? 'iron0' : u < -0.3 ? 'iron2' : u < 0.45 ? 'iron1' : 'iron0');
    }
  }
  // Head: hatch, lifting eye, feed pipes
  p.oval(41, 8, 22, 9, 'iron2').ring(41, 8, 22, 9, 'bone').oval(45, 9, 14, 6, 'iron1').rect(50, 3, 4, 9, 'iron3').vl(53, 3, 9, 'iron0').hl(48, 2, 8, 'bone').hl(48, 3, 8, 'iron1');
  for (const s of [-1, 1]) for (let j = 0; j < 5; j++) {
    const x = cx + s * (18 + j), c: C = (['amber0', 'skin2', 'amber1', 'amber1', 'amber0'] as C[])[s < 0 ? 4 - j : j];
    p.vl(x, 18 + j, 6, c); p.line(x, 18 + j, cx + s * (36 - (s < 0 ? 0 : 0) + j), 30 + j, c);
    p.vl(cx + s * (36 + j), 30 + j, 56 - Math.abs(j - 2), c);
  }
  for (const s of [-1, 1]) for (const y of [44, 68]) p.rect(cx + (s > 0 ? 35 : -41), y, 7, 4, 'iron2').hl(cx + (s > 0 ? 35 : -41), y, 7, 'bone').hl(cx + (s > 0 ? 35 : -41), y + 3, 7, 'iron0');
  // Warning band and lettering
  for (let i = 4; i < W - 3; i++) { const u = (i / W) * 2 - 1, sag = Math.round(9 * Math.sqrt(1 - u * u)); for (let j = 0; j < 5; j++) p.set(L + i, 71 + j + sag, (i + j) % 10 < 5 ? 'amber1' : 'black'); }
  p.rect(41, 66 + 1, 22, 9, 'bone').frame(41, 67, 22, 9, 'iron1').text(44, 69, 'CORE', 'black');
}

// ------------------------------------------------------------------ lift lobby

/** Bare concrete, the shape every column starts from. */
function pillar(p: Px, v: number): void {
  box(p, 1, 1, 16, 8, 38, CONCRETE);
  for (let y = 16; y < 46; y += 7) p.hl(2, y, 14, 'iron1').hl(2, y + 1, 14, 'iron3');
  for (let y = 10; y < 46; y++) for (let x = 2; x < 16; x++) { const n = noise(x, y, 5, 90 + v); if (n > 0.78) p.set(x, y, 'iron3'); else if (n < 0.2 && bayer(x, y, 7)) p.set(x, y, 'iron1'); }
  p.hl(1, 46, 16, 'black');
}
/** Lift lobby: board-marked concrete with the column's own number, some of it broken back to the bars. */
function liftPillar(p: Px, n: number): void {
  pillar(p, n);
  for (const [x, y] of [[4, 13], [12, 13], [4, 41], [12, 41]]) p.rect(x, y, 2, 1, 'black').hl(x, y + 1, 2, 'iron3');
  if (n % 3 === 0) { p.rect(9, 33, 7, 9, 'iron1').hl(9, 33, 7, 'black').vl(9, 34, 7, 'iron0').vl(11, 34, 8, 'amber1').vl(14, 34, 8, 'amber0').hl(10, 42, 6, 'bone').set(8, 35, 'iron1').set(8, 38, 'iron1'); }
  if (n) p.caps(6, 19, String(n), 'iron0');
}
/** Laboratory: the wall's own enamel and green tile, wrapped round a column. */
function labPillar(p: Px, v: number): void {
  box(p, 1, 1, 16, 8, 38, ENAMEL);
  p.rect(2, 20, 14, 2, 'teal1').hl(2, 28, 14, 'bone').hl(2, 29, 14, 'moss0').rect(2, 30, 14, 12, 'moss2');
  for (let x = 2; x < 16; x += 5) p.vl(x, 30, 12, 'moss1');
  p.hl(2, 35, 14, 'moss1').hl(2, 41, 14, 'moss1').rect(1, 42, 16, 4, 'iron2').hl(1, 42, 16, 'iron3').vl(16, 10, 36, 'steel').hl(1, 46, 16, 'black');
  if (v) p.rect(8, 31, 4, 4, 'iron2').hl(8, 31, 4, 'iron1').rect(4, 12, 6, 4, 'iron3').dots('bone', 5, 16, 7, 16); else p.rect(4, 36, 3, 5, 'iron2').hl(4, 36, 3, 'iron1');
}
/** Security: dark cladding in two panels, with the band that runs round the walls. */
function securityPillar(p: Px, v: number): void {
  box(p, 1, 1, 16, 8, 38, NAVY);
  p.vl(8, 10, 30, 'coal').vl(9, 10, 30, 'steel').hl(2, 11, 14, 'steel').rect(2, 32, 14, 2, 'teal1').hl(2, 33, 14, 'teal0').rect(1, 40, 16, 6, 'iron2').hl(1, 40, 16, 'iron3').hl(1, 45, 16, 'iron0').hl(1, 46, 16, 'black');
  p.rect(3, 16, 5, 7, 'black').hl(3, 16, 5, 'haze').text(4, 17, 'ABC'[v], 'mist');
}
/** Reactor: a riveted steel column between two flanges, painted against knocks at the foot. */
function reactorPillar(p: Px, v: number): void {
  box(p, 1, 1, 16, 8, 38, IRON);
  p.rect(5, 10, 8, 28, 'iron1').vl(5, 10, 28, 'black').vl(12, 10, 28, 'iron3').vl(6, 10, 28, 'iron0');
  for (let y = 12; y < 38; y += 5) p.dots('bone', 3, y, 14, y).dots('iron0', 3, y + 1, 14, y + 1);
  p.rect(1, 21, 16, 5, 'iron2').hl(1, 21, 16, 'bone').hl(1, 25, 16, 'iron0').hl(1, 23, 16, 'red1');
  for (let y = 38; y < 46; y++) for (let x = 1; x < 17; x++) p.set(x, y, (x + y) % 8 < 4 ? 'amber1' : 'iron0');
  p.hl(1, 38, 16, 'skin2').hl(1, 45, 16, 'black').hl(1, 46, 16, 'black');
  for (let y = 10; y < 38; y++) for (let x = 1; x < 17; x++) if (noise(x, y, 4, 120 + v) > 0.79) p.set(x, y, bayer(x, y, 9) ? 'amber0' : 'amber1');
}
function bench(p: Px): void {
  p.rect(1, 3, 32, 7, 'skin1'); for (let j = 0; j < 7; j += 3) p.hl(1, 3 + j, 32, 'skin2').hl(1, 5 + j, 32, 'amber0');
  p.hl(1, 10, 32, 'amber0').rect(4, 10, 3, 7, 'iron2').rect(27, 10, 3, 7, 'iron2').vl(4, 10, 7, 'iron3').vl(27, 10, 7, 'iron3').vl(6, 10, 7, 'iron0').vl(29, 10, 7, 'iron0').hl(3, 17, 5, 'iron0').hl(26, 17, 5, 'iron0').vl(17, 3, 7, 'amber0').dots('iron3', 5, 4, 5, 8, 28, 4, 28, 8);
}
function trolley(p: Px, v: number): void {
  p.rect(1, 17, 30, 3, 'iron2').hl(1, 17, 30, 'bone').hl(1, 20, 30, 'iron0').vl(31, 4, 15, 'iron3').vl(32, 4, 15, 'iron1').hl(28, 4, 5, 'iron3').hl(28, 5, 4, 'iron1').vl(28, 5, 12, 'iron2');
  if (v === 0) { box(p, 3, 6, 11, 4, 8, BLUE); p.hl(3, 13, 11, 'slate').rect(7, 11, 3, 3, 'bone'); box(p, 14, 9, 12, 3, 6, RED); p.hl(17, 8, 6, 'iron1').set(17, 9, 'iron1').set(22, 9, 'iron1').dots('iron3', 15, 14, 24, 14); }
  else { box(p, 2, 9, 25, 5, 4, IRON); p.art(3, 4, ['...www....', '.wwwwwww..', 'wwwgwwwww.', 'wwgwwwgwww', '.wwwwwgww.'], { w: 'bone', g: 'iron3' }); p.rect(16, 5, 8, 5, 'moss1').hl(16, 5, 8, 'moss2').hl(16, 9, 8, 'moss0'); }
  for (const x of [4, 25]) p.rect(x, 21, 4, 4, 'iron0').set(x + 1, 22, 'iron3');
}

export function securityDecor(add: AddDecor): void {
  for (const v of [0, 1]) add('console', sprite(50, 38, (p) => consoleDesk(p, v, -1)), { on: [0, 1, 2, 3].map((f) => sprite(50, 38, (p) => consoleDesk(p, v, f))), fps: 3 });
  for (const v of [0, 1]) add('serverRack', sprite(17, 41, (p) => serverRack(p, v, -1)), { on: [0, 1, 2, 3, 4].map((f) => sprite(17, 41, (p) => serverRack(p, v, f))), fps: 5 });
  for (let m = 0; m < 16; m++) add('glassWall', sprite(16, 32, (p) => glassWall(p, m), false));
  for (let m = 0; m < 16; m++) add('cage', sprite(16, 32, (p) => cage(p, m), false));
  add('turnstile', sprite(20, 23, turnstile));
  for (const v of [0, 1]) add('gunLocker', sprite(34, 41, (p) => gunLocker(p, v)));
  add('pump', sprite(50, 51, (p) => pump(p, -1)), { on: [0, 1, 2, 3].map((f) => sprite(50, 51, (p) => pump(p, f))), fps: 10 });
  add('coolantTank', sprite(35, 51, (p) => coolantTank(p, -1)), { on: [0, 1].map((f) => sprite(35, 51, (p) => coolantTank(p, f))), fps: 1 });
  for (let m = 0; m < 16; m++) add('railing', sprite(16, 26, (p) => railing(p, m), false));
  for (let m = 0; m < 16; m++) add('coolantChannel', sprite(16, 16, (p) => coolantChannel(p, m, 0), false), { on: [0, 1, 2, 3].map((f) => sprite(16, 16, (p) => coolantChannel(p, m, f), false)), fps: 5 });
  for (const v of [0, 1]) add('pipeStack', sprite(18, 53, (p) => { const t = new Px(16, 52); pipeStack(t, v); p.blit(t, 1, 1); }));
  add('coreVessel', sprite(104, 120, (p) => coreVessel(p, -1, false)), { on: Array.from({ length: 8 }, (_, f) => sprite(104, 120, (p) => coreVessel(p, f, false))), hot: Array.from({ length: 8 }, (_, f) => sprite(104, 120, (p) => coreVessel(p, f, true))), fps: 8 });
  for (const v of [0, 1]) add('pillar', sprite(18, 48, (p) => pillar(p, v)));
  for (const v of [0, 1]) add('pillar', sprite(18, 48, (p) => labPillar(p, v)), { only: 'lab' });
  const clad = [[8, 12], [8, 15], [23, 12]].map(([x, y], i) => [x, y, sprite(18, 48, (p) => securityPillar(p, i))] as const);
  for (const px of placed('pillar', clad[0][2], clad)) add('pillar', px, { only: 'security' });
  for (const v of [0, 1, 2]) add('pillar', sprite(18, 48, (p) => reactorPillar(p, v)), { only: 'reactor' });
  // Numbered as the builders would have, row by row from the lift.
  const columns = [[5, 9], [10, 9], [24, 11], [29, 11], [34, 13], [5, 17], [24, 17], [29, 17], [11, 19]].map(([x, y], i) => [x, y, sprite(18, 48, (p) => liftPillar(p, i + 1))] as const);
  for (const px of placed('pillar', sprite(18, 48, (p) => liftPillar(p, 0)), columns)) add('pillar', px, { only: 'lift' });
  add('bench', sprite(34, 19, bench));
  for (const v of [0, 1]) add('trolley', sprite(34, 26, (p) => trolley(p, v)));
}
