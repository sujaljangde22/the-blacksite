// Laboratory furniture.
import { Px, type C } from './env-px';
import { ENAMEL, box, lines, panel, screen, sprite } from './env-kit';
import type { AddDecor } from './decor';

function bed(p: Px, v: number): void {
  // Head rail, mattress seen from above, then the foot end facing us.
  p.rect(2, 1, 16, 8, 'iron3').hl(2, 1, 16, 'bone').hl(3, 3, 14, 'iron1').hl(3, 5, 14, 'iron1').vl(17, 1, 8, 'iron1');
  p.rect(3, 7, 14, 24, 'frost').vl(3, 7, 24, 'bone').vl(16, 8, 23, 'mist');
  if (v !== 2) {
    p.rect(5, 8, 10, 6, 'bone').hl(5, 13, 10, 'mist').vl(14, 8, 6, 'mist').hl(7, 10, 5, 'frost').hl(8, 11, 5, 'mist').dots('iron3', 5, 13, 14, 13);
  }
  if (v === 0) {
    p.rect(2, 16, 16, 15, 'moss1').hl(2, 16, 16, 'bone').hl(2, 17, 16, 'frost').hl(2, 18, 16, 'moss2').vl(2, 18, 13, 'moss2').vl(17, 18, 13, 'moss0');
    p.line(6, 20, 9, 30, 'moss2').line(7, 20, 10, 30, 'moss0').line(13, 22, 12, 30, 'moss2').line(14, 22, 13, 30, 'moss0');
  } else if (v === 1) { // thrown back in a hurry
    p.art(2, 15, [
      '......gggg......', '...ggGGGGGgg....', '..gGGGdGGGGGgg..', '.gGGdddGGGGGGGg.', '.GGdGGGGGddGGGGg', '.dGGGGGddGGGGGGG',
      '..dGGGGGGGGGdGGG', '...ddGGGGGGddGGG', '.....ddGGGGGGGGd', '.......dGGGGGGGd', '........dGGGGGdd', '.........dGGGGd.', '..........dGGGd.', '..........dGGdd.', '...........ddd..',
    ], { g: 'moss2', G: 'moss1', d: 'moss0' });
  } else { // stripped, straps undone
    p.rect(3, 7, 14, 24, 'steel').vl(3, 7, 24, 'haze').vl(16, 8, 23, 'slate');
    for (const y of [12, 21]) p.hl(2, y, 16, 'amber1').hl(2, y + 1, 16, 'amber0').rect(8, y - 1, 4, 4, 'iron3').rect(9, y, 2, 2, 'amber0');
    p.dither(7, 25, 6, 4, 'slate', 8);
  }
  p.rect(2, 31, 16, 7, 'iron2').hl(2, 31, 16, 'bone').hl(3, 33, 14, 'iron3').vl(17, 31, 7, 'iron1').hl(2, 37, 16, 'iron1');
  p.rect(6, 33, 7, 5, 'bone').hl(6, 33, 7, 'iron1').hl(7, 35, 5, 'iron3').hl(7, 36, 3, 'iron3');
  p.rect(2, 38, 2, 3, 'iron1').rect(16, 38, 2, 3, 'iron1').dots('iron3', 2, 38, 16, 38);
}

/** A curtain running away from us: scalloped top edge, then the near end hanging in folds. */
function curtain(p: Px, v: number): void {
  p.vl(7, 1, 26, 'iron3').vl(8, 1, 26, 'iron1');
  for (let y = 2; y < 24; y++) {
    const q = (y + v * 2) % 6, out = q === 2 || q === 3 ? 1 : 0;
    p.hl(4 - out, y, 8 + out * 2, 'moss1').set(4 - out, y, 'moss2').set(5 - out, y, q < 3 ? 'moss2' : 'moss1').set(11 + out, y, 'moss0');
    if (q === 5) p.hl(5, y, 6, 'moss0');
    p.vl(7, y, 1, q === 0 ? 'bone' : 'iron3').set(8, y, 'iron1');
  }
  const fold: C[] = ['moss1', 'moss2', 'bone', 'moss2', 'moss1', 'moss0', 'moss1', 'moss2', 'moss2', 'moss1', 'moss0', 'moss0'];
  for (let i = 0; i < 12; i++) p.vl(2 + i, 23 + (i % 5 === 2 ? 0 : 1), 27 + [0, 1, 1, 1, 0, 0, 1, 2, 2, 1, 0, 0][i], fold[i]);
  p.hl(2, 23, 12, 'moss2').hl(2, 22, 12, 'iron3').hl(2, 45, 12, 'moss0').dither(3, 46, 10, 4, 'moss0', 5);
  if (v === 1) p.rect(9, 40, 3, 6, 'moss0').line(8, 41, 9, 47, 'black');
}
function curtainRail(p: Px, v: number): void {
  for (const x of [1, 47]) p.vl(x, 1, 38, 'bone').vl(x + 1, 1, 38, 'iron2').hl(x - 1, 38, 4, 'iron2').hl(x - 1, 39, 4, 'iron1');
  p.hl(1, 1, 48, 'bone').hl(1, 2, 48, 'iron2').hl(1, 3, 48, 'iron1');
  const gap = v === 0 ? [99, 99] : v === 1 ? [19, 29] : [34, 45];
  for (let i = 3; i < 47; i++) {
    if (i >= gap[0] && i <= gap[1]) continue;
    const near = i < gap[0] ? gap[0] - i : i - gap[1], f = near < 9 ? (i * 2) % 6 : (i + (i >> 4)) % 9;
    const c: C = near < 9 ? (['moss1', 'moss2', 'moss2', 'moss1', 'moss0', 'moss0'] as C[])[f] : (['moss1', 'moss2', 'bone', 'moss2', 'moss2', 'moss1', 'moss1', 'moss0', 'moss1'] as C[])[f];
    p.vl(i, 4, 31 + (f === 2 || f === 3 ? 1 : 0), c);
    if (i % 6 === 1) p.set(i, 3, 'bone').set(i, 4, 'iron1');
  }
  for (let i = 3; i < 47; i++) if (p.has(i, 30)) { p.shade(i, 30, 1, 5, 1, 7).shade(i, 4, 1, 2, 1, 8); if (i % 9 !== 2) p.set(i, 11, 'moss1'); }
}

function ivStand(p: Px, v: number): void {
  p.vl(7, 3, 28, 'bone').vl(8, 3, 28, 'iron2');
  p.hl(3, 3, 9, 'bone').dots('iron3', 3, 4, 11, 4).set(3, 5, 'iron3');
  p.rect(1, 5, 5, 9, 'frost').vl(1, 5, 9, 'bone').vl(5, 6, 8, 'haze').rect(2, 9, 3, 4, v ? 'red1' : 'mist').hl(2, 9, 3, v ? 'skin1' : 'bone').hl(1, 14, 5, 'haze').set(3, 15, 'haze');
  p.line(3, 16, 4, 22, 'mist').line(4, 22, 10, 26, 'mist').line(10, 26, 11, 20, 'mist');
  p.rect(6, 15, 4, 6, 'iron3').hl(6, 15, 4, 'bone').rect(7, 17, 2, 2, 'teal0').vl(9, 15, 6, 'iron1');
  p.line(8, 30, 2, 33, 'iron3').line(8, 30, 13, 33, 'iron2').line(7, 30, 7, 34, 'bone').dots('iron0', 1, 34, 2, 34, 13, 34, 14, 34, 7, 35, 8, 35);
}

function monitorCart(p: Px, f: number): void { // f: -1 dead, 0..3 heartbeat
  box(p, 2, 20, 14, 3, 5, ENAMEL); box(p, 2, 28, 14, 2, 4, ENAMEL);
  p.vl(3, 25, 5, 'iron2').vl(14, 25, 5, 'iron2').rect(5, 23, 8, 1, 'haze').rect(4, 26, 7, 3, 'iron2').hl(4, 26, 7, 'iron3');
  p.rect(2, 33, 3, 2, 'iron0').rect(13, 33, 3, 2, 'iron0');
  p.rect(7, 16, 4, 5, 'iron1');
  p.rect(1, 2, 16, 14, 'iron3').hl(1, 2, 16, 'bone').vl(1, 2, 14, 'bone').vl(16, 3, 13, 'iron1').hl(2, 15, 15, 'iron1');
  screen(p, 3, 4, 12, 8, f >= 0);
  p.dots('iron0', 3, 13, 5, 13).set(14, 13, f >= 0 ? 'glow' : 'iron0');
  if (f >= 0) {
    const beat = [8, 8, 8, 6, 10, 5, 9, 8, 8, 8, 8, 8], at = f * 3;
    for (let i = 0; i < 12; i++) if ((i - at + 12) % 12 > 1) p.set(3 + i, beat[i], (i - at + 12) % 12 > 8 ? 'glow' : 'cyan');
  }
}

function sink(p: Px): void {
  box(p, 1, 9, 32, 9, 14, ENAMEL);
  p.rect(5, 11, 15, 6, 'steel').hl(5, 11, 15, 'slate').vl(5, 11, 6, 'slate').hl(6, 16, 14, 'haze').set(12, 14, 'navy').hl(8, 13, 5, 'haze');
  p.vl(12, 4, 7, 'bone').vl(13, 4, 7, 'iron2').hl(12, 4, 1, 'bone').rect(12, 4, 2, 2, 'bone').vl(12, 11, 2, 'iron3').dots('iron3', 9, 9, 16, 9).dots('bone', 9, 8, 16, 8);
  p.rect(24, 11, 5, 4, 'moss2').hl(24, 11, 5, 'bone').hl(24, 15, 5, 'moss0').rect(22, 6, 3, 6, 'frost').hl(22, 6, 3, 'bone').vl(24, 7, 5, 'haze').hl(22, 5, 2, 'iron2');
  for (const x of [3, 18]) panel(p, x, 20, 13, 11, ENAMEL);
  p.vl(14, 24, 3, 'iron1').vl(20, 24, 3, 'iron1').hl(1, 32, 32, 'iron1');
  p.dither(4, 28, 9, 3, 'haze', 5);
}

function cabinet(p: Px, v: number): void {
  box(p, 1, 1, 32, 5, 36, ENAMEL);
  const bottles = (x: number, y: number, s: number): void => {
    const set: C[][] = [['moss2', 'moss1'], ['frost', 'haze'], ['skin1', 'amber0'], ['mist', 'steel'], ['bone', 'iron3'], ['teal1', 'teal0']];
    for (let i = 0, o = x; o < x + 10; i++) {
      const k = (s * 5 + i * 3) % 7; if (k === 6) { o += 2; continue; }
      const [a, b] = set[k], w = k === 4 ? 3 : 2, h = 3 + ((s + i) % 3);
      if (o + w > x + 11) break;
      p.rect(o, y - h, w, h, a).vl(o + w - 1, y - h, h, b).set(o, y - h - 1, 'iron3'); o += w + (i % 2 ? 1 : 0);
    }
  };
  for (const [n, x] of [[0, 3], [1, 18]]) {
    p.rect(x, 8, 13, 19, 'slate').frame(x, 8, 13, 19, 'haze').hl(x, 8, 13, 'steel');
    for (let s = 0; s < 3; s++) { p.hl(x + 1, 14 + s * 6, 11, 'mist').hl(x + 1, 15 + s * 6, 11, 'navy'); if (!(v === 1 && n === 1 && s < 2)) bottles(x + 1, 14 + s * 6, s + n * 3 + v * 7); }
    if (v === 1 && n === 1) p.art(x + 1, 9, ['w....w.', '.w..w..', '..ww...', '..w.w..', '.w...w.'], { w: 'mist' });
    else p.line(x + 2, 13, x + 5, 9, 'mist').line(x + 2, 15, x + 8, 9, 'haze');
  }
  for (const x of [3, 18]) panel(p, x, 29, 13, 10, ENAMEL);
  p.vl(14, 32, 4, 'iron1').vl(19, 32, 4, 'iron1').rect(6, 31, 5, 3, 'red1').hl(8, 31, 1, 'bone').vl(8, 31, 3, 'bone').hl(7, 32, 3, 'bone').hl(1, 40, 32, 'iron1');
}

function labBench(p: Px, v: number): void {
  box(p, 1, 13, 48, 10, 14, ENAMEL);
  p.hl(2, 22, 46, 'mist');
  for (const x of [3, 18, 33]) { panel(p, x, 25, 14, 5, ENAMEL); p.hl(x + 5, 27, 4, 'iron1'); panel(p, x, 30, 14, 6, ENAMEL); p.hl(x + 5, 32, 4, 'iron1'); }
  p.hl(1, 36, 48, 'iron1');
  const flask = (x: number, y: number, c: C, d: C): void => { p.vl(x + 2, y, 3, 'frost').vl(x + 3, y, 3, 'haze').rect(x + 1, y + 3, 4, 2, 'mist').rect(x, y + 5, 6, 4, c).vl(x + 5, y + 5, 4, d).set(x + 1, y + 6, 'bone').hl(x, y + 9, 6, d); };
  const scope = (x: number): void => {
    p.rect(x, 17, 9, 3, 'iron1').hl(x, 17, 9, 'iron2').rect(x + 6, 6, 3, 11, 'iron2').vl(x + 6, 6, 11, 'iron3').vl(x + 8, 7, 10, 'iron0').rect(x + 1, 5, 6, 3, 'iron2').hl(x + 1, 5, 6, 'bone').rect(x + 2, 8, 3, 4, 'iron1').vl(x + 2, 8, 4, 'iron3').hl(x, 14, 7, 'iron3').hl(x, 15, 7, 'iron0').line(x + 1, 4, x + 3, 2, 'iron3').line(x + 2, 4, x + 4, 2, 'iron1');
  };
  const rack = (x: number): void => { p.rect(x, 14, 13, 5, 'iron2').hl(x, 14, 13, 'iron3').hl(x, 18, 13, 'iron0'); for (let i = 0; i < 4; i++) p.vl(x + 1 + i * 3, 9, 8, 'frost').vl(x + 2 + i * 3, 9, 8, 'haze').rect(x + 1 + i * 3, 13, 2, 4, i === 1 ? 'red1' : i === 2 ? 'moss1' : 'mist'); };
  const page = (x: number, y: number): void => { p.rect(x, y, 7, 6, 'bone').vl(x + 6, y, 6, 'iron3').hl(x + 1, y + 5, 6, 'iron3'); lines(p, x + 1, y + 1, 4, 2, 'iron3', x); };
  if (v === 0) { scope(4); page(16, 15); rack(24); flask(40, 10, 'moss2', 'moss1'); }
  else { rack(3); flask(18, 9, 'skin1', 'amber0'); flask(25, 11, 'mist', 'steel'); scope(37); p.art(31, 17, ['.ww..', 'w..w.', '.w..w'], { w: 'mist' }); }
}

function tank(p: Px, f: number): void { // f: -1 dark, 0..3 bubbling
  const on = f >= 0, x = 3, w = 28;
  // Plinth
  p.oval(1, 41, 32, 11, 'iron1').rect(1, 41, 32, 6, 'iron1').hl(1, 42, 32, 'iron3').oval(1, 36, 32, 11, 'iron2').ring(1, 36, 32, 11, 'iron3');
  p.rect(13, 47, 8, 3, 'iron0').dots(on ? 'glow' : 'iron2', 15, 48).dots(on ? 'cyan' : 'iron2', 18, 48);
  // Liquid column, darker at both edges
  for (let i = 0; i < w; i++) {
    const t = i / (w - 1), c: C = t < 0.06 ? 'steel' : t < 0.14 ? 'haze' : t < 0.2 ? 'mist' : t < 0.3 ? 'teal1' : t > 0.94 ? 'slate' : t > 0.82 ? 'teal0' : 'teal1';
    const u = (t - 0.5) * 2, sag = Math.round(4 * Math.sqrt(Math.max(0, 1 - u * u)));
    p.vl(x + i, 10, 28 + sag, c);
  }
  p.dither(9, 11, 16, 28, 'teal0', on ? 2 : 11).dither(9, 31, 16, 8, 'teal0', on ? 6 : 14);
  // What is left of the specimen
  const body: C = on ? 'teal0' : 'black';
  p.art(11, 15, ['....bbb.....', '...bbbbb....', '...bbbbbb...', '....bbbb....', '...bbbbbb...', '..bbbbbbbb..', '..bbbbbbbb..', '..bb.bbbb.b.', '..b..bbbb.b.', '.bb..bbbb...', '.b...bbb....', '.....bbbb...', '.....bb.bb..', '.....bb..b..', '....bb...bb.', '....b.....b.', '....b....bb.', '...bb....b..'], { b: body });
  if (on) {
    const rise = f * 6;
    for (const [bx, by] of [[9, 30], [22, 20], [24, 33], [12, 14], [19, 36], [8, 21]]) p.set(bx, 12 + ((by - 12 - rise + 240) % 25), (bx & 1) ? 'glow' : 'cyan');
    p.hl(8, 38, 18, 'cyan').hl(10, 39, 14, 'glow').hl(7, 12, 5, 'cyan');
  } else p.hl(8, 38, 18, 'teal0');
  p.vl(6, 13, 22, 'frost').vl(7, 15, 8, 'mist').vl(27, 16, 14, 'haze');
  // Cap and hoses
  p.rect(2, 5, 30, 7, 'iron2').oval(2, 1, 30, 9, 'iron3').ring(2, 1, 30, 9, 'bone').hl(3, 11, 28, 'iron0').hl(2, 10, 30, 'iron1').vl(31, 5, 6, 'iron1').vl(2, 5, 6, 'iron3');
  p.oval(11, 2, 12, 5, 'iron1').hl(13, 2, 8, 'iron2').line(17, 4, 25, 0, 'iron0').line(17, 3, 25, 0, 'steel').rect(16, 3, 3, 2, 'iron3');
}

function wheelchair(p: Px): void {
  p.rect(4, 4, 11, 12, 'slate').hl(4, 4, 11, 'steel').vl(4, 4, 12, 'steel').vl(14, 5, 11, 'navy').hl(5, 9, 9, 'navy');
  p.rect(2, 2, 2, 4, 'iron0').rect(15, 2, 2, 4, 'iron0').dots('iron3', 2, 2, 15, 2);
  p.rect(3, 15, 13, 5, 'steel').hl(3, 15, 13, 'haze').hl(3, 19, 13, 'navy').hl(2, 13, 2, 'iron3').hl(15, 13, 2, 'iron3').vl(2, 13, 5, 'iron2').vl(16, 13, 5, 'iron1');
  for (const x of [1, 15]) { p.oval(x, 14, 4, 12, 'iron0').oval(x + 1, 16, 2, 8, 'iron2').vl(x, 17, 5, 'iron2').dots('bone', x + 1, 19); }
  p.vl(6, 20, 4, 'iron3').vl(12, 20, 4, 'iron2').rect(5, 24, 3, 2, 'iron2').rect(11, 24, 3, 2, 'iron1');
}

function fallenLight(p: Px): void {
  // A ceiling fitting that came down at an angle, one tube snapped.
  p.art(1, 1, [
    '......................iibb......',
    '................iibbbbiiiib.....',
    '..........iibbbbiiiiiisssiid....',
    '....iibbbbiiiiiisssfffffiidd....',
    '..ibiiiiiisssffffffsssiiidd.....',
    '..iiissffffffsssiiiiiiddd.......',
    '...iiisssiiiiiiiiddddd..........',
    '....diiiiiddddddd.......f.......',
    '.....ddddd........f..f..........',
    '...............ff....f..m..m....',
    '.........m...f.......m..........',
    '.......................f........',
  ], { i: 'iron2', b: 'bone', s: 'iron1', f: 'frost', d: 'iron0', m: 'mist' });
  p.line(26, 2, 31, 0, 'iron0').line(25, 5, 30, 8, 'amber0').line(3, 7, 0, 10, 'iron0');
}

export function labDecor(add: AddDecor): void {
  for (const v of [0, 1, 2]) add('bed', sprite(20, 42, (p) => bed(p, v)));
  for (const v of [0, 1]) add('curtain', sprite(16, 52, (p) => curtain(p, v)));
  for (const v of [0, 1, 2]) add('curtainRail', sprite(50, 41, (p) => curtainRail(p, v)));
  for (const v of [0, 1]) add('ivStand', sprite(16, 37, (p) => ivStand(p, v)));
  add('monitorCart', sprite(18, 36, (p) => monitorCart(p, -1)), { on: [0, 1, 2, 3].map((f) => sprite(18, 36, (p) => monitorCart(p, f))), fps: 5 });
  add('sink', sprite(34, 34, sink));
  for (const v of [0, 1]) add('cabinet', sprite(34, 42, (p) => cabinet(p, v)));
  for (const v of [0, 1]) add('labBench', sprite(50, 38, (p) => labBench(p, v)));
  add('tank', sprite(34, 53, (p) => tank(p, -1)), { on: [0, 1, 2, 3].map((f) => sprite(34, 53, (p) => tank(p, f))), fps: 4 });
  add('wheelchair', sprite(19, 27, wheelchair));
  add('fallenLight', sprite(34, 14, fallenLight, false));
}
