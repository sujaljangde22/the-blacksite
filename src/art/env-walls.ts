// Wall faces (two tiles tall), and the near-black wall tops with their lit rim.
import { DECOR, TILE, type RoomId } from '../core/types';
import { ZONES } from '../content/zones';
import { Px, Rng, bayer, darker, hash, lighter, noise, capsWidth, type C } from './env-px';
import type { Kind, RoomMap } from './env-map';

const mod = (a: number, n: number): number => ((a % n) + n) % n;
interface Run { x0: number; x1: number; y: number }
interface Ctx { p: Px; X: number; Y: number; W: number; free(tx: number, n?: number): boolean; rng: Rng; run: Run }

// ------------------------------------------------------------------ materials, one per room

function labFace(c: Ctx): void {
  const { p, X, Y, W, free, rng } = c;
  for (let i = 0; i < W; i++) for (let v = 0; v < 32; v++) {
    const x = X + i, s = mod(x, 48);
    let col: C;
    if (v < 1) col = 'bone';
    else if (v < 17) {
      col = v < 4 ? 'frost' : v < 6 && bayer(x, v, 8) ? 'frost' : 'mist';
      if (s === 0) col = 'haze'; else if (s === 1) col = 'frost';
      if (v === 10) col = 'teal1'; else if (v === 11) col = 'teal1'; else if (v === 12) col = 'haze';
    } else if (v === 17) col = 'bone'; else if (v === 18) col = 'iron3'; else if (v === 19) col = 'moss0';
    else if (v < 28) {
      const t = mod(x, 8);
      col = t === 0 || v === 24 ? 'moss1' : 'moss2';
      if (t === 1 && (v === 20 || v === 25)) col = 'bone';
      else if (v >= 26 && t !== 0 && bayer(x, v, 5)) col = 'moss1';
    } else col = v === 28 ? 'iron3' : v === 29 ? 'iron2' : v === 30 ? 'iron1' : 'iron0';
    p.set(x, Y + v, col);
  }
  // Tiles that fell off, and paint lifting off damp plaster.
  for (let i = 0; i < W; i += 8) {
    const x = Math.ceil(X / 8) * 8 + i;
    if (x + 8 > X + W || hash(x, Y, 5) > 0.05) continue;
    p.rect(x + 1, Y + 20, 7, 4, 'iron2').hl(x + 1, Y + 20, 7, 'iron1').dots('iron3', x + 3, Y + 22, x + 6, Y + 21);
  }
  peel(c, 2, 15, 'iron3', 0.035);
  drips(c, 'haze', 0.03);
  for (const tx of modules(c)) {
    const x = tx * TILE, r = rng.next();
    if (r < 0.16) medRail(p, x + 1, Y + 13);
    else if (r < 0.3) vent(p, x + 1, Y + 2, 14, 7, 'iron3');
    else if (r < 0.42) socket(p, x + 5, Y + 21);
    else if (r < 0.52 && free(tx, 2)) conduit(p, x + 8, Y, 17, 'iron3');
  }
}

function storageFace(c: Ctx): void {
  const { p, X, Y, W, rng } = c;
  const ribs: C[] = ['bone', 'iron3', 'iron3', 'iron2', 'iron1', 'iron2'];
  for (let i = 0; i < W; i++) for (let v = 0; v < 32; v++) {
    const x = X + i, u = mod(x, 6);
    let col: C;
    if (v < 3) col = v === 0 ? 'iron3' : v === 1 ? 'iron2' : 'iron0';
    else if (v < 22) {
      col = ribs[u];
      if (v > 13 && u === 0) col = 'iron3';
      if (v === 3) col = darker(col);
      if (v > 18 && bayer(x, v, (v - 18) * 3)) col = darker(col);
    } else if (v === 22) col = 'iron3'; else if (v === 23) col = 'iron0';
    else if (v < 30) {
      const stripe = mod(x + v, 12) < 6, lane = hash(x >> 6, Y, 9) < 0.62;
      col = lane ? (stripe ? 'amber1' : 'coal') : 'iron2';
      if (v === 24 && lane && stripe) col = 'skin2';
      if (!lane && v === 24) col = 'iron3';
      if (lane && noise(x, v + Y, 5, 14) > 0.66) col = stripe ? 'amber0' : 'iron1';
      if (noise(x, v + Y, 7, 15) > 0.74) col = bayer(x, v, 10) ? 'iron2' : 'iron1';
    } else col = v === 30 ? 'iron1' : 'black';
    p.set(x, Y + v, col);
  }
  rust(c, 3, 21, 0.08);
  // Upright beams every four tiles.
  for (let x = Math.ceil(X / 64) * 64; x <= X + W - 9; x += 64) {
    if (x < X + 3) continue;
    p.rect(x, Y, 9, 31, 'steel').vl(x, Y, 31, 'mist').vl(x + 1, Y, 31, 'haze').vl(x + 2, Y, 31, 'haze').vl(x + 3, Y, 31, 'slate').vl(x + 7, Y, 31, 'slate').vl(x + 8, Y, 31, 'navy').vl(x + 9, Y + 3, 27, 'iron1');
    for (const v of [4, 12, 26]) p.set(x + 1, Y + v, 'frost').set(x + 1, Y + v + 1, 'navy').set(x + 6, Y + v, 'haze').set(x + 6, Y + v + 1, 'navy');
    p.rect(x - 1, Y + 29, 11, 2, 'slate').hl(x - 1, Y + 29, 11, 'haze');
  }
  for (const tx of modules(c)) {
    const x = tx * TILE, r = rng.next();
    if (mod(x, 64) < 12 || mod(x, 64) > 52) continue;
    if (r < 0.14) { // number plate, unless a sign beside it would run into it and read as one label
      if (!c.free(tx - 1) || !c.free(tx + 1)) continue;
      p.rect(x + 1, Y + 6, 14, 9, 'coal').frame(x + 1, Y + 6, 14, 9, 'iron1').text(x + 3, Y + 8, `${String.fromCharCode(65 + mod(tx, 5))}-${1 + mod(tx, 8)}`, 'bone');
    } else if (r < 0.26) vent(p, x + 1, Y + 5, 14, 8, 'iron2');
    else if (r < 0.4) conduit(p, x + 7, Y + 2, 20, 'iron3');
  }
}

function securityFace(c: Ctx): void {
  const { p, X, Y, W, rng } = c;
  for (let i = 0; i < W; i++) for (let v = 0; v < 32; v++) {
    const x = X + i, u = mod(x, 32), r = hash(x >> 5, Y, 31);
    let col: C;
    if (v === 0) col = 'mist'; else if (v === 1) col = 'steel'; else if (v === 2) col = 'coal';
    else if (v < 24) {
      col = 'slate';
      if (u === 0) col = 'coal'; else if (u === 1 || v === 3) col = 'steel'; else if (u === 31) col = 'navy';
      if (r < 0.34 && u > 3 && u < 29 && v > 5 && v < 21) { // acoustic panel
        col = u === 4 || v === 6 ? 'navy' : u === 28 || v === 20 ? 'steel' : mod(u, 3) === 0 && mod(v, 3) === 0 ? 'coal' : 'slate';
      } else if (r > 0.62 && u > 3 && u < 29 && v > 5 && v < 17) { // smoked glass
        const g = mod(u + v, 32);
        col = u === 4 || v === 6 ? 'coal' : u === 28 || v === 16 ? 'steel' : g > 12 && g < 16 ? 'slate' : g === 18 ? 'slate' : 'black';
      } else if (u > 1 && u < 31 && v > 3 && v < 8 && bayer(x, v, 6 - v + 3)) col = 'steel';
    } else if (v === 24) col = 'teal1'; else if (v === 25) col = 'teal0';
    else if (v < 29) col = v === 26 ? 'iron3' : 'iron2';
    else col = v === 29 ? 'iron1' : v === 30 ? 'iron0' : 'ink';
    if (v > 25 && v < 29 && u === 0) col = 'iron0';
    p.set(x, Y + v, col);
  }
  for (const tx of modules(c)) {
    const x = tx * TILE, r = rng.next(), plain = hash(x >> 5, Y, 31);
    if (plain < 0.34 || plain > 0.62) continue;
    if (r < 0.25) { // intercom
      p.rect(x + 4, Y + 9, 7, 11, 'iron1').frame(x + 4, Y + 9, 7, 11, 'iron0').hl(x + 5, Y + 9, 5, 'iron3');
      for (let j = 0; j < 3; j++) p.hl(x + 6, Y + 12 + j * 2, 3, 'black');
      p.set(x + 6, Y + 18, 'red1').set(x + 8, Y + 18, 'teal1');
    } else if (r < 0.45) conduit(p, x + 8, Y + 2, 22, 'steel');
    else if (r < 0.65) vent(p, x + 1, Y + 5, 14, 7, 'steel');
  }
}

function reactorFace(c: Ctx): void {
  const { p, X, Y, W, free, rng } = c;
  for (let i = 0; i < W; i++) for (let v = 0; v < 32; v++) {
    const x = X + i, u = mod(x, 40), half = v < 17;
    let col: C;
    if (v === 0) col = 'bone'; else if (v === 1) col = 'iron3'; else if (v === 2) col = 'iron0';
    else if (v < 28) {
      col = 'iron2';
      const u2 = half ? u : mod(x + 20, 40);
      if (u2 === 0) col = 'iron0'; else if (u2 === 1) col = 'iron3'; else if (u2 === 39) col = 'iron1';
      if (v === 16) col = 'iron1'; else if (v === 17) col = 'iron0'; else if (v === 18 || v === 3) col = 'iron3';
      const rv = half ? v === 5 || v === 14 : v === 20 || v === 26;
      if (rv && u2 > 1 && mod(u2, 6) === 4) col = 'bone';
      if ((half ? v === 6 || v === 15 : v === 21 || v === 27) && u2 > 1 && mod(u2, 6) === 4) col = 'iron0';
      if (!half && v > 24 && bayer(x, v, (v - 24) * 3) && col === 'iron2') col = 'iron1';
      if (half && (v === 9 || v === 10)) col = 'red1';
      if (half && (v === 9 || v === 10) && noise(x, v + Y, 6, 45) > 0.6) col = 'iron2';
    } else col = v === 28 ? 'iron3' : v === 29 ? 'iron1' : 'black';
    p.set(x, Y + v, col);
  }
  rust(c, 4, 27, 0.13);
  // Ribs.
  for (let x = Math.ceil(X / 80) * 80; x <= X + W - 8; x += 80) {
    if (x < X + 3) continue;
    p.rect(x, Y, 8, 31, 'iron1').vl(x, Y, 31, 'bone').vl(x + 1, Y, 31, 'iron3').vl(x + 2, Y, 31, 'iron2').vl(x + 7, Y, 31, 'iron0').vl(x + 8, Y + 3, 27, 'iron1');
    for (let v = 4; v < 30; v += 6) p.set(x + 4, Y + v, 'iron3').set(x + 4, Y + v + 1, 'black');
  }
  for (const tx of modules(c)) {
    const x = tx * TILE, r = rng.next();
    if (mod(x, 80) < 10 || mod(x, 80) > 66) continue;
    if (r < 0.2) { // rising pipe with a valve
      for (let v = 2; v < 30; v++) p.set(x + 5, Y + v, 'amber0').set(x + 6, Y + v, 'skin2').set(x + 7, Y + v, 'amber1').set(x + 8, Y + v, 'amber1').set(x + 9, Y + v, 'amber0');
      for (const v of [4, 25]) p.rect(x + 4, Y + v, 7, 2, 'amber1').hl(x + 4, Y + v, 6, 'skin2').hl(x + 4, Y + v + 2, 7, 'black');
      p.rect(x + 4, Y + 13, 7, 3, 'iron1').hl(x + 3, Y + 14, 9, 'red1').hl(x + 3, Y + 13, 9, 'skin1').set(x + 7, Y + 15, 'iron3');
    } else if (r < 0.32) vent(p, x + 1, Y + 19, 14, 7, 'iron2');
    else if (r < 0.46 && free(tx, 2)) { // warning plate
      p.rect(x + 3, Y + 5, 11, 9, 'skin2').frame(x + 3, Y + 5, 11, 9, 'amber0').hl(x + 4, Y + 6, 9, 'bone').hl(x + 4, Y + 12, 9, 'amber1');
      p.art(x + 5, Y + 6, ['...k...', '..kkk..', '..k.k..', '.kk.kk.', '.kkkkk.', 'kkk.kkk'], { k: 'black' });
    }
  }
}

function liftFace(c: Ctx): void {
  const { p, X, Y, W, free, rng, run } = c;
  for (let i = 0; i < W; i++) for (let v = 0; v < 32; v++) {
    const x = X + i, board = Math.floor(v / 7), slip = Math.floor(hash(board, run.y, 51) * 80), j = mod(x + slip, 80), vv = mod(v, 7);
    const tone = hash(Math.floor((x + slip) / 80), board + run.y * 9, 52);
    let col: C = 'iron3';
    if (v < 2) col = 'bone';
    else if (vv === 6) col = 'iron2';
    else if (vv === 0) col = noise(x, v * 9 + run.y, 12, 53) > 0.35 ? 'bone' : 'iron3';
    else if (j === 0) col = 'iron2';
    else if (tone < 0.3 && bayer(x, v, 4)) col = 'iron2';
    else if (tone > 0.8 && bayer(x, v, 3)) col = 'bone';
    else if (vv === 3 && noise(x, v * 9 + run.y, 16, 54) < 0.22) col = 'iron2';
    if (v > 27) col = v === 28 ? 'iron2' : v === 29 ? 'iron1' : v === 30 ? 'iron1' : 'iron0';
    p.set(x, Y + v, col);
  }
  // Formwork tie holes in a strict grid.
  for (let x = Math.ceil(X / 24) * 24; x < X + W - 3; x += 24) for (const v of [9, 23]) p.rect(x, Y + v, 2, 2, 'iron0').hl(x, Y + v + 2, 2, 'bone');
  drips(c, 'iron2', 0.05);
  peel(c, 3, 26, 'iron2', 0.008);
  for (const tx of modules(c)) {
    const x = tx * TILE, r = rng.next();
    if (r < 0.1) { // exposed bar
      p.rect(x + 3, Y + 12, 10, 8, 'iron1').hl(x + 3, Y + 12, 10, 'iron0').hl(x + 4, Y + 20, 8, 'bone');
      for (let q = 0; q < 3; q++) p.vl(x + 5 + q * 3, Y + 12, 8, 'amber0').set(x + 5 + q * 3, Y + 14, 'amber1');
    } else if (r < 0.2 && free(tx, 1)) conduit(p, x + 8, Y + 2, 26, 'iron2');
  }
}

const FACES: Record<RoomId, (c: Ctx) => void> = { lab: labFace, storage: storageFace, security: securityFace, reactor: reactorFace, lift: liftFace };
const LETTER: Record<RoomId, { c: C; v: number }> = {
  lab: { c: 'teal0', v: 2 }, storage: { c: 'bone', v: 8 }, security: { c: 'mist', v: 11 }, reactor: { c: 'bone', v: 6 }, lift: { c: 'iron1', v: 11 },
};

// ------------------------------------------------------------------ shared fittings and damage

/** Tiles of this run with room for a fitting. */
function* modules(c: Ctx): Generator<number> {
  for (let tx = c.run.x0; tx <= c.run.x1; tx++) if (c.free(tx) && hash(tx, c.run.y, 77) < 0.55) yield tx;
}
function vent(p: Px, x: number, y: number, w: number, h: number, c: C): void {
  p.rect(x, y, w, h, darker(c)).frame(x, y, w, h, c).hl(x, y, w, lighter(c)).hl(x, y + h, w, darker(c, 2));
  for (let j = y + 2; j < y + h - 1; j += 2) p.hl(x + 2, j, w - 4, 'black').hl(x + 2, j + 1, w - 4, darker(c));
}
function conduit(p: Px, x: number, y: number, h: number, c: C): void {
  p.vl(x, y, h, lighter(c)).vl(x + 1, y, h, c).vl(x + 2, y, h, darker(c, 2));
  p.rect(x - 2, y + h - 5, 7, 6, c).hl(x - 2, y + h - 5, 7, lighter(c)).hl(x - 2, y + h, 7, darker(c)).vl(x + 4, y + h - 5, 6, darker(c)).hl(x - 2, y + h + 1, 7, darker(c, 2)).dots(darker(c, 2), x, y + h - 3, x + 2, y + h - 2);
  p.hl(x - 1, y + 4, 5, c).hl(x - 1, y + 5, 5, darker(c, 2));
}
function socket(p: Px, x: number, y: number): void {
  p.rect(x, y, 7, 5, 'bone').frame(x, y, 7, 5, 'iron3').hl(x, y + 5, 7, 'moss0').dots('iron0', x + 2, y + 2, x + 4, y + 2);
}
/** Medical gas outlets above a bed. */
function medRail(p: Px, x: number, y: number): void {
  p.rect(x, y, 14, 4, 'bone').hl(x, y, 14, 'white').hl(x, y + 3, 14, 'iron3').hl(x, y + 4, 14, 'haze');
  p.rect(x + 2, y + 1, 2, 2, 'teal1').rect(x + 6, y + 1, 2, 2, 'iron1').rect(x + 10, y + 1, 2, 2, 'red1');
}
function peel(c: Ctx, v0: number, v1: number, bare: C, share: number): void {
  const { p, X, Y, W } = c, off = (x: number, v: number): boolean => v >= v0 && v <= v1 && noise(x, v * 1.3 + Y * 3, 9, 81) * 0.7 + noise(x, v + Y, 4, 82) * 0.3 > 0.86 - share * 3;
  for (let x = X; x < X + W; x++) for (let v = v0; v <= v1; v++) {
    if (!off(x, v)) continue;
    // The paint has thickness: shade under its upper edge, light on its lower one.
    p.set(x, Y + v, !off(x, v - 1) || !off(x - 1, v) ? darker(bare) : bare);
    if (!off(x, v + 1) && v < v1) p.set(x, Y + v + 1, 'bone');
  }
}
function drips(c: Ctx, col: C, share: number): void {
  const { p, X, Y, W } = c;
  for (let x = X; x < X + W; x++) {
    if (hash(x, Y, 83) > share) continue;
    const len = 4 + Math.floor(hash(x, Y, 84) * 12);
    for (let v = 1; v < 1 + len; v++) if (v < len * 0.6 || bayer(x, v, 8)) p.set(x, Y + v, col);
  }
}
function rust(c: Ctx, v0: number, v1: number, share: number): void {
  const { p, X, Y, W } = c;
  for (let x = X; x < X + W; x++) for (let v = v0; v <= v1; v++) {
    const n = noise(x, (v - v0) * 0.55 + Y * 3, 7, 85) * 0.75 + noise(x, v + Y, 3, 86) * 0.25;
    if (n > 0.8 - share) p.set(x, Y + v, n > 0.87 - share ? (bayer(x, v, 9) ? 'amber0' : 'amber1') : bayer(x, v, 7) ? 'amber1' : (p.get(x, Y + v) ?? 'iron2'));
  }
}

// ------------------------------------------------------------------ composition

export function paintWalls(m: RoomMap): { face: Px; top: Px } {
  const W = m.w * TILE, H = m.h * TILE, face = new Px(W, H), top = new Px(W, H), id = m.room.id;
  const busy = new Set<number>(), hidden = new Set<number>();
  const block = (s: Set<number>, x: number, y: number, w = 1, h = 1): void => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) s.add((y + j) * m.w + x + i); };
  for (const d of m.room.decor) {
    const def = DECOR[d.key];
    if (def.layer === 'wall') block(busy, d.x, d.y, def.w, def.h);
    else if (def.layer === 'stand') block(hidden, d.x, d.y - 1, def.w, 1);
  }
  for (const c of m.room.cameras) block(busy, c.x, c.y - 1, 1, 2);
  for (const o of m.room.objects) {
    if (o.kind === 'duct') block(busy, o.x, o.y - 1, 1, 2);
    else if (o.kind === 'door' || o.kind === 'lift' || o.kind === 'maglock') block(busy, o.x - 1, o.y - 2, o.w + 2, o.h + 2);
    else if (o.kind === 'hide' || o.kind === 'panel' || o.kind === 'terminal' || o.kind === 'switch' || o.kind === 'machine') block(hidden, o.x, o.y - 1);
  }
  const runs: Run[] = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.kind(x, y) !== 'faceL') continue;
    const x0 = x;
    while (m.kind(x + 1, y) === 'faceL') x++;
    runs.push({ x0, x1: x, y });
  }
  const signs = letters(m, runs, (tx, y) => busy.has(y * m.w + tx) || busy.has((y - 1) * m.w + tx) || hidden.has(y * m.w + tx));
  for (const s of signs) block(busy, s.tx, s.y - 1, s.need, 2);
  for (const run of runs) {
    const X = run.x0 * TILE, Y = (run.y - 1) * TILE, w = (run.x1 - run.x0 + 1) * TILE;
    const free = (tx: number, n = 1): boolean => {
      for (let i = 0; i < n; i++) if (tx + i > run.x1 || busy.has(run.y * m.w + tx + i) || busy.has((run.y - 1) * m.w + tx + i)) return false;
      return true;
    };
    // Styles draw in room pixels so seams line up from one stretch of wall to the next.
    FACES[id]({ p: face, X, Y, W: w, free, rng: new Rng(`${id}-${run.x0}-${run.y}`), run });
    const strip = face.crop(X, Y, w, 32);
    ends(strip, m, run, w);
    face.blit(strip, X, Y);
  }
  for (const s of signs) drawSign(face, id, s);
  tops(top, m);
  return { face, top };
}

/** Outside corners catch or lose the light; inside corners fall into shadow. */
function ends(p: Px, m: RoomMap, run: Run, w: number): void {
  const side = (k: Kind, right: boolean, y: number): void => {
    if (k === 'floor' || k === 'pass') {
      if (k === 'pass') return;
      if (right) p.shade(w - 1, y, 1, 16, 2).shade(w - 3, y, 2, 16, 1);
      else p.shade(0, y, 1, 16, -1).shade(1, y, 1, 16, -1, 8);
    } else if (right) p.shade(w - 1, y, 1, 16, 1).shade(w - 3, y, 2, 16, 1, 5);
    else p.shade(0, y, 2, 16, 1).shade(2, y, 2, 16, 1, 8).shade(4, y, 3, 16, 1, 4);
  };
  for (const [dy, y] of [[-1, 0], [0, 16]]) {
    side(m.kind(run.x0 - 1, run.y + dy), false, y);
    side(m.kind(run.x1 + 1, run.y + dy), true, y);
  }
}

interface Sign { word: string; tx: number; y: number; need: number }
/** Finds a clear stretch for each zone's name, once per zone, on its longest wall. */
function letters(m: RoomMap, runs: Run[], taken: (tx: number, y: number) => boolean): Sign[] {
  const done = new Set<string>(), out: Sign[] = [];
  for (const run of [...runs].sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0))) {
    const mid = (run.x0 + run.x1) >> 1, zone = m.zoneAt(mid, run.y + 1) ?? m.zoneAt(mid, run.y);
    const word = (ZONES.find((z) => z.id === zone)?.name ?? { lab: 'Level 4', storage: 'Receiving', security: 'Entry', reactor: 'Airlock', lift: 'Exit' }[m.room.id]).toUpperCase();
    if (done.has(word)) continue;
    const need = Math.ceil((capsWidth(word) + 10) / TILE);
    for (let tx = run.x0; tx + need - 1 <= run.x1; tx++) {
      let ok = true;
      for (let i = 0; i < need && ok; i++) ok = !taken(tx + i, run.y);
      if (!ok) continue;
      out.push({ word, tx, y: run.y, need });
      done.add(word);
      break;
    }
  }
  return out;
}
function drawSign(face: Px, id: RoomId, s: Sign): void {
  const L = LETTER[id], cw = capsWidth(s.word), x = s.tx * TILE + ((s.need * TILE - cw) >> 1), y = (s.y - 1) * TILE + L.v, t = new Px(cw, 7).caps(0, 0, s.word, L.c);
  const plate = id === 'reactor' || id === 'storage';
  if (plate) face.rect(x - 4, y - 3, t.w + 8, 13, 'coal').hl(x - 4, y - 3, t.w + 8, 'iron2').vl(x - 4, y - 3, 13, 'iron1').hl(x - 4, y + 10, t.w + 8, 'black').dots('iron3', x - 3, y - 2, x + t.w + 2, y - 2);
  for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) if (t.has(i, j) && (plate || noise(x + i, y + j, 3, 91) < 0.96)) face.set(x + i, y + j, L.c);
}

const RIM: Record<RoomId, { lip: C; hi: C; lo: C }> = {
  lab: { lip: 'mist', hi: 'haze', lo: 'navy' }, storage: { lip: 'iron3', hi: 'iron2', lo: 'iron0' },
  security: { lip: 'haze', hi: 'steel', lo: 'navy' }, reactor: { lip: 'iron3', hi: 'iron2', lo: 'iron0' }, lift: { lip: 'bone', hi: 'iron3', lo: 'iron0' },
};

/** Pixels from each wall-top pixel to the nearest visible surface, capped at 60. */
function depth(m: RoomMap): Uint8Array {
  const W = m.w * TILE, H = m.h * TILE, d = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = m.isTop(x >> 4, y >> 4) ? 60 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = Math.min(d[y * W + x], 1 + (x ? d[y * W + x - 1] : 60), 1 + (y ? d[(y - 1) * W + x] : 60));
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) d[y * W + x] = Math.min(d[y * W + x], 1 + (x < W - 1 ? d[y * W + x + 1] : 60), 1 + (y < H - 1 ? d[(y + 1) * W + x] : 60));
  return d;
}

function tops(p: Px, m: RoomMap): void {
  const R = RIM[m.room.id], seed = 95, near = (x: number, y: number, r: number): boolean => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!m.isTop(x + i, y + j)) return true;
    return false;
  };
  const far = depth(m), W = p.w;
  for (let ty = 0; ty < m.h; ty++) for (let tx = 0; tx < m.w; tx++) {
    const k = m.kind(tx, ty);
    if (k !== 'top' && k !== 'void') continue;
    const X = tx * TILE, Y = ty * TILE;
    p.rect(X, Y, 16, 16, 'ink');
    if (k === 'void' || !near(tx, ty, 3)) continue;
    // Solid rock fades to nothing away from the rooms.
    for (let y = Y; y < Y + 16; y++) for (let x = X; x < X + 16; x++) {
      const v = Math.floor((38 - far[y * W + x] + noise(x, y, 11, 96) * 10) * 0.9);
      if (v >= 16 || v > 0 && bayer(x, y, v)) p.set(x, y, 'black');
    }
    const close = near(tx, ty, 1);
    // Sparse structure so wide tops are not flat.
    if (close) for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      const x = X + i, y = Y + j;
      if (mod(x + y, 16) === 0 && noise(x, y, 18, seed) > 0.5) p.set(x, y, 'coal');
      else if (hash(x, y, seed) < 0.008) p.set(x, y, 'coal');
    }
    const open = (dx: number, dy: number): boolean => !m.isTop(tx + dx, ty + dy);
    const n = open(0, -1), s = open(0, 1), w = open(-1, 0), e = open(1, 0);
    if (n) p.hl(X, Y + 1, 16, R.lo).hl(X, Y, 16, R.hi);
    if (w) p.vl(X + 1, Y, 16, R.lo).vl(X, Y, 16, R.hi);
    if (e) p.vl(X + 14, Y, 16, R.lo).vl(X + 15, Y, 16, R.hi);
    if (s) p.hl(X, Y + 13, 16, R.lo).hl(X, Y + 14, 16, R.hi).hl(X, Y + 15, 16, R.lip);
    // Keep the outer line on top where two rims meet, and close the inside corners.
    if (n) p.hl(X, Y, 16, R.hi);
    if (w) p.vl(X, Y, 16, s ? R.lip : R.hi);
    if (e) p.vl(X + 15, Y, 16, R.hi);
    if (s) p.hl(X, Y + 15, 16, R.lip);
    if (!n && !w && open(-1, -1)) p.rect(X, Y, 2, 2, R.lo).set(X, Y, R.hi);
    if (!n && !e && open(1, -1)) p.rect(X + 14, Y, 2, 2, R.lo).set(X + 15, Y, R.hi);
    if (!s && !w && open(-1, 1)) p.rect(X, Y + 13, 2, 3, R.lo).vl(X, Y + 14, 2, R.hi).set(X, Y + 15, R.lip);
    if (!s && !e && open(1, 1)) p.rect(X + 14, Y + 13, 2, 3, R.lo).vl(X + 15, Y + 14, 2, R.hi).set(X + 15, Y + 15, R.lip);
    // Bolts or seams on the cap, evenly spaced.
    if (n && !w && !e && tx % 4 === 1) p.dots(R.hi, X + 7, Y + 4).dots('ink', X + 7, Y + 5);
    if (s && tx % 4 === 3) p.vl(X + 8, Y + 13, 3, 'black');
    if ((w || e) && ty % 4 === 2) p.hl(w ? X : X + 14, Y + 8, 2, 'black');
  }
}
