// Floors: a material per grid character, then wear, then the dark contact edge along walls.
import { DECOR, TILE, type RoomId } from '../core/types';
import { footprint } from '../core/solid';
import { ZONES } from '../content/zones';
import { Px, Rng, bayer, capsWidth, darker, hash, lighter, noise, type C } from './env-px';
import type { RoomMap } from './env-map';

type Mat = (x: number, y: number, d: number) => C;

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Welded sheet flooring: big calm rectangles, thin seams, a few sheets worn a shade darker. */
function sheets(base: C, seam: C, w: number, h: number, seed: number): Mat {
  return (x, y) => {
    const row = Math.floor(y / h), ox = x + (row & 1) * Math.floor(w / 2), col = Math.floor(ox / w);
    const u = mod(ox, w), v = mod(y, h), r = hash(col, row, seed);
    if (u === 0 || v === 0) return hash(x >> 2, y >> 2, seed + 3) < 0.12 ? base : seam;
    if ((u === 1 || v === 1) && r > 0.3 && hash(x >> 3, y >> 3, seed + 1) < 0.55) return lighter(base);
    // Worn sheets: a cloudy patch that never fills the sheet, so no even dot pattern shows.
    const n = r < 0.3 ? noise(x, y, 17, seed + 5) - Math.abs(u / w - 0.5) * 0.5 - Math.abs(v / h - 0.5) * 0.5 : 0;
    if (n > 0.3 && bayer(x, y, n > 0.42 ? 4 : 2)) return seam;
    return base;
  };
}

/** Clinic tile with a coloured border line that follows the walls. */
function clinic(base: C, grout: C, accent: C, seed: number): Mat {
  return (x, y, d) => {
    if (d === 11 || d === 12) return mod(x, 16) === 0 || mod(y, 16) === 0 ? darker(accent) : accent;
    const u = mod(x, 16), v = mod(y, 16), tx = x >> 4, ty = y >> 4, r = hash(tx, ty, seed);
    if (u === 0 || v === 0) return grout;
    if (r < 0.035 && d < 40) { // corner broken off: a clean diagonal bite with a shaded lip, in the floor's own tones
      const flip = r < 0.018, e = (flip ? 16 - u : u) + v - 13 - Math.floor(noise(x, y, 4, seed + 2) * 5);
      if (e < 0) return e === -1 ? lighter(base) : e < -1 && hash(x, y, seed + 4) < 0.08 ? base : grout;
    }
    if (u === 1 || v === 1) return r > 0.45 ? lighter(base) : base;
    if (r > 0.9 && u + v > 9 && u + v < 13 && u > 2 && v > 2) return lighter(base);
    if (r > 0.05 && r < 0.17 && noise(x, y, 8, seed + 5) > 0.4 && bayer(x, y, 5)) return grout;
    if ((u === 15 || v === 15) && r > 0.6 && bayer(x, y, 6)) return grout;
    return base;
  };
}

/** Steel floor plates with countersunk bolts; some are tread plate, some are patched. */
function plates(base: C, seam: C, size: number, bolt: C, seed: number, treadShare: number): Mat {
  return (x, y) => {
    const u = mod(x, size), v = mod(y, size), px = Math.floor(x / size), py = Math.floor(y / size), r = hash(px, py, seed);
    if (u === 0 || v === 0) return seam;
    if (u === 1 || v === 1) return hash(x >> 2, y >> 2, seed + 1) < 0.6 ? lighter(base) : base;
    if (u === size - 1 || v === size - 1) return bayer(x, y, 8) ? darker(base) : base;
    const e = 4, bu = Math.min(Math.abs(u - e), Math.abs(u - (size - e))), bv = Math.min(Math.abs(v - e), Math.abs(v - (size - e)));
    if (bu === 0 && bv === 0) return seam;
    if (bu === 1 && bv === 0 && u < size / 2) return bolt;
    if (r < treadShare && u > 6 && v > 6 && u < size - 6 && v < size - 6) {
      // Short raised bars, well apart, so the plate reads as a texture and not as wire mesh.
      const a = mod(u, 8) - 2, b = mod(v, 8) - 2, lean = mod(Math.floor(u / 8) + Math.floor(v / 8), 2) === 0;
      return a >= 0 && a < 4 && b === (lean ? a : 3 - a) ? darker(base) : base;
    }
    if (r > 0.8 && noise(x, y, 14, seed + 5) > 0.62 && bayer(x, y, 3)) return darker(base);
    return base;
  };
}

/** Raised access floor: long tiles, a soft diagonal sheen, now and then a vent tile. */
function access(base: C, seam: C, seed: number): Mat {
  return (x, y) => {
    const u = mod(x, 32), v = mod(y, 32), r = hash(x >> 5, y >> 5, seed);
    if (u === 0 || v === 0) return seam;
    if (u === 1 || v === 1) return r > 0.25 && hash(x >> 3, y >> 3, seed + 1) < 0.7 ? lighter(base) : base;
    if (r < 0.1 && u > 5 && v > 5 && u < 28 && v < 28) {
      const a = mod(u, 3), b = mod(v, 4);
      return a !== 0 && b === 1 ? darker(base, 3) : a !== 0 && b === 2 ? lighter(base) : base;
    }
    const s = u + v + Math.floor(r * 40);
    if (r > 0.45 && mod(s, 64) > 26 && mod(s, 64) < 32 && bayer(x, y, 3)) return lighter(base);
    if ((u === 31 || v === 31) && bayer(x, y, 7)) return seam;
    return base;
  };
}

function concrete(base: C, seed: number, joint: number): Mat {
  const lo = darker(base), hi = lighter(base);
  return (x, y) => {
    const jx = mod(x, joint), jy = mod(y, joint);
    if (jx === 0 || jy === 0) return hash(x >> 1, y >> 1, seed + 5) < 0.1 ? base : lo;
    if (jx === 1 || jy === 1) return bayer(x, y, 7) ? hi : base;
    const n = noise(x, y, 26, seed) * 0.65 + noise(x, y, 9, seed + 1) * 0.35;
    if (n > 0.73) return bayer(x, y, n > 0.82 ? 4 : 2) ? hi : base;
    if (n < 0.34) return bayer(x, y, n < 0.24 ? 5 : 2) ? lo : base;
    const s = hash(x, y, seed + 2);
    return s < 0.004 ? hi : s > 0.995 ? lo : base;
  };
}

/** Frost lies thick by the walls and thins out along the walked middle. */
function frost(base: C, seed: number): Mat {
  const under = plates(base, darker(base), 32, lighter(base), seed, 0);
  return (x, y, d) => {
    const n = noise(x, y, 22, seed) * 0.6 + noise(x, y, 7, seed + 1) * 0.4 + Math.max(0, 16 - d) * 0.02 - 0.06;
    const u = under(x, y, d);
    if (n > 0.7) return hash(x, y, seed + 2) < 0.03 ? 'white' : bayer(x, y, n > 0.77 ? 14 : 8) ? 'frost' : 'mist';
    if (n > 0.55) return bayer(x, y, Math.floor((n - 0.55) * 90) + 2) ? 'mist' : u;
    return u;
  };
}

/** Walkway grating: bars over a drop, with a pipe run just visible below. */
function grating(bar: C, seed: number): Mat {
  const hi = lighter(bar), lo = darker(bar);
  return (x, y) => {
    const u = mod(x, 32), v = mod(y, 32);
    if (u === 0 || v === 0) return 'black';
    if (u === 31 || v === 31) return lo;
    if (u === 1 || v === 1) return hi;
    if (v === 2 || u === 2 || u === 30 || v === 30) return bar;
    if ((u === 4 && v === 4) || (u === 28 && v === 4)) return hi;
    if (mod(v, 4) === 3) return mod(u, 8) === 7 ? hi : bar;
    if (mod(u, 8) === 7) return bar;
    const run = hash(0, y >> 5, seed) < 0.6 ? mod(y, 32) : -1;
    if (run > 11 && run < 20) return run < 14 ? 'slate' : 'navy';
    return mod(v, 4) === 0 ? 'ink' : 'black';
  };
}

const PASS: Mat = (x, y) => {
  const v = mod(y, 4), u = mod(x, 16);
  return u === 0 ? 'iron0' : v === 0 ? 'iron3' : v === 1 ? 'iron2' : v === 2 ? 'iron1' : 'iron1';
};

const STYLES: Record<RoomId, Record<string, Mat>> = {
  lab: {
    '.': sheets('steel', 'slate', 64, 48, 11), '_': clinic('haze', 'steel', 'moss1', 12), ':': grating('iron2', 13),
    ',': concrete('iron2', 14, 96), '~': frost('steel', 15),
  },
  storage: {
    '.': plates('iron2', 'iron1', 32, 'iron3', 21, 0.2), '_': clinic('haze', 'steel', 'teal1', 22), ':': grating('iron2', 23),
    ',': concrete('iron2', 24, 80), '~': frost('steel', 25),
  },
  security: {
    '.': access('steel', 'slate', 31), '_': sheets('slate', 'navy', 64, 64, 32), ':': grating('steel', 33),
    ',': concrete('iron2', 34, 96), '~': frost('steel', 35),
  },
  reactor: {
    '.': plates('iron2', 'iron0', 48, 'iron3', 41, 0.25), '_': plates('steel', 'slate', 32, 'haze', 42, 0), ':': grating('iron2', 43),
    ',': concrete('iron2', 44, 64), '~': frost('steel', 45),
  },
  lift: {
    '.': plates('iron2', 'iron1', 32, 'iron3', 51, 0), '_': sheets('haze', 'steel', 48, 48, 52), ':': grating('iron2', 53),
    ',': concrete('iron3', 54, 96), '~': frost('haze', 55),
  },
};

interface Wear { scuff: number; stain: number; crack: number; grime: number; rust: number }
const WEAR: Record<RoomId, Wear> = {
  lab: { scuff: 1, stain: 0.8, crack: 0.9, grime: 1, rust: 0 },
  storage: { scuff: 1.5, stain: 1.2, crack: 1, grime: 1.2, rust: 0.7 },
  security: { scuff: 0.7, stain: 0.5, crack: 0.25, grime: 0.7, rust: 0 },
  reactor: { scuff: 1, stain: 1.2, crack: 0.2, grime: 1.3, rust: 1.4 },
  lift: { scuff: 0.8, stain: 1.2, crack: 1.4, grime: 1.1, rust: 0.3 },
};

export function paintFloors(m: RoomMap): Px {
  const W = m.w * TILE, H = m.h * TILE, p = new Px(W, H), style = STYLES[m.room.id];
  for (let ty = 0; ty < m.h; ty++) for (let tx = 0; tx < m.w; tx++) {
    if (!m.isWalk(tx, ty)) continue;
    const mat = m.kind(tx, ty) === 'pass' ? PASS : style[m.char(tx, ty)] ?? style['.'];
    for (let y = ty * TILE; y < ty * TILE + TILE; y++) for (let x = tx * TILE; x < tx * TILE + TILE; x++) p.set(x, y, mat(x, y, m.dist[y * W + x]));
  }
  joins(p, m);
  names(p, m);
  wear(p, m, WEAR[m.room.id]);
  contact(p, m);
  return p;
}

/**
 * Each zone's name painted once on its floor, on the clear stretch nearest the zone's middle. Power panels talk
 * about zones by name, so the floor says which one you are standing in.
 */
function names(p: Px, m: RoomMap): void {
  const paint: C = m.room.id === 'lift' ? 'iron1' : 'mist';
  const taken = new Set<number>(), block = (x: number, y: number, w: number, h: number): void => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) taken.add((y + j) * m.w + x + i); };
  for (const d of m.room.decor) { const def = DECOR[d.key], up = def.layer === 'stand' ? (def.opaque ? 2 : 1) : 0; if (def.layer !== 'wall') block(d.x, d.y - up, def.w, def.h + up); }
  for (const o of m.room.objects) { const f = footprint(o); block(f.x, f.y - 1, f.w, f.h + 1); }
  for (const id of new Set(m.room.zones.map((z) => z.zone))) {
    const word = ZONES.find((z) => z.id === id)!.name.toUpperCase(), cw = capsWidth(word, 2), n = Math.ceil((cw + 6) / TILE);
    const tiles: [number, number][] = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.kind(x, y) === 'floor' && m.zoneAt(x, y) === id) tiles.push([x, y]);
    const cx = tiles.reduce((s, t) => s + t[0], 0) / tiles.length, cy = tiles.reduce((s, t) => s + t[1], 0) / tiles.length;
    let best: [number, number] | null = null, near = Infinity;
    for (const [x, y] of tiles) {
      const clear = (tx: number, ty: number): boolean => m.kind(tx, ty) === 'floor' && !taken.has(ty * m.w + tx);
      let ok = true, crowd = 0;
      for (let i = 0; i < n && ok; i++) {
        ok = clear(x + i, y) && m.zoneAt(x + i, y) === id && m.char(x + i, y) !== ':' && m.char(x + i, y) === m.char(x, y);
        crowd += +!clear(x + i, y - 1) + +!clear(x + i, y + 1);
      }
      const far = Math.hypot(x + n / 2 - cx, (y - cy) * 1.4) + crowd * 1.5;
      if (ok && far < near) { near = far; best = [x, y]; }
    }
    if (!best) continue;
    const X = best[0] * TILE + ((n * TILE - cw) >> 1), Y = best[1] * TILE + 1, t = new Px(cw, 14).caps(0, 0, word, 'bone', 2);
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if (t.has(x, y) && noise(X + x, Y + y, 3, 101) < 0.88 && hash(X + x, Y + y, 102) > 0.05) p.set(X + x, Y + y, paint);
  }
}

/** A metal strip where one material meets another. */
function joins(p: Px, m: RoomMap): void {
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.kind(x, y) !== 'floor') continue;
    const c = m.char(x, y), X = x * TILE, Y = y * TILE;
    if (m.kind(x + 1, y) === 'floor' && m.char(x + 1, y) !== c) p.vl(X + 14, Y, 16, 'iron3').vl(X + 15, Y, 16, 'iron2').vl(X + 16, Y, 16, 'iron0');
    if (m.kind(x, y + 1) === 'floor' && m.char(x, y + 1) !== c) p.hl(X, Y + 14, 16, 'iron3').hl(X, Y + 15, 16, 'iron2').hl(X, Y + 16, 16, 'iron0');
  }
}

function wear(p: Px, m: RoomMap, k: Wear): void {
  const W = p.w, rng = new Rng(`wear-${m.room.id}`);
  const spots: [number, number][] = [], edge: [number, number][] = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.kind(x, y) !== 'floor' || m.char(x, y) === ':') continue;
    spots.push([x, y]);
    if (m.dist[(y * TILE + 8) * W + x * TILE + 8] < 20) edge.push([x, y]);
  }
  if (!spots.length) return;
  const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < p.h && m.dist[y * W + x] > 0 && m.kind(x >> 4, y >> 4) === 'floor' && m.char(x >> 4, y >> 4) !== ':';
  const at = (list: [number, number][]): [number, number] => { const [x, y] = rng.of(list); return [x * TILE + rng.int(0, 15), y * TILE + rng.int(0, 15)]; };

  // Dirt drifts against the walls.
  for (let y = 0; y < p.h; y++) for (let x = 0; x < W; x++) {
    const d = m.dist[y * W + x];
    if (!d || d > 18 || !on(x, y)) continue;
    const n = noise(x, y, 13, 71) * 0.7 + noise(x, y, 5, 72) * 0.3 + (18 - d) * 0.014;
    if (n > 0.66 && bayer(x, y, Math.min(9, Math.floor((n - 0.66) * 40 * k.grime) + 1))) p.shadeAt(x, y);
  }
  // Stains: soft-edged blotches, denser in the middle.
  for (let i = 0; i < spots.length * 0.02 * k.stain; i++) {
    const [cx, cy] = at(rng.chance(0.7) && edge.length ? edge : spots), r = rng.int(5, 13), s = rng.int(0, 999), rust = rng.chance(k.rust * 0.4);
    for (let y = -r; y <= r; y++) for (let x = -r * 1.4 | 0; x <= r * 1.4; x++) {
      if (!on(cx + x, cy + y)) continue;
      const e = 1 - Math.hypot(x / 1.4, y) / r + (noise(cx + x, cy + y, 5, s) - 0.5) * 0.7;
      if (e < 0.12) continue;
      if (!bayer(cx + x, cy + y, e > 0.55 ? 8 : e > 0.3 ? 5 : 2)) continue;
      if (rust) p.set(cx + x, cy + y, e > 0.5 ? 'amber1' : 'amber0'); else p.shadeAt(cx + x, cy + y);
    }
  }
  // Scuffs: bundles of short drag marks along the direction people walked.
  for (let i = 0; i < spots.length * 0.045 * k.scuff; i++) {
    const [cx, cy] = at(spots), tx = cx >> 4, ty = cy >> 4;
    let run = 0, rise = 0;
    for (let s = 1; s < 5; s++) { run += +m.isWalk(tx + s, ty) + +m.isWalk(tx - s, ty); rise += +m.isWalk(tx, ty + s) + +m.isWalk(tx, ty - s); }
    const across = run === rise ? rng.chance(0.5) : run > rise, light = rng.chance(0.3);
    for (let n = rng.int(1, 4); n > 0; n--) {
      const a = rng.int(-6, 6), b = rng.int(-4, 4), len = rng.int(3, 11), bend = rng.chance(0.4) ? rng.int(2, len) : 99;
      for (let s = 0; s < len; s++) {
        const o = b + (s > bend ? 1 : 0), x = cx + (across ? a + s : o), y = cy + (across ? o : a + s);
        if (on(x, y) && (s > 0 && s < len - 1 || bayer(x, y, 8))) p.shadeAt(x, y, light ? -1 : 1);
      }
    }
  }
  // Cracks run out from the walls.
  for (let i = 0; i < edge.length * 0.022 * k.crack; i++) {
    let [x, y] = at(edge), a = rng.next() * Math.PI * 2;
    if (!'_,'.includes(m.char(x >> 4, y >> 4))) continue;
    for (let s = rng.int(12, 34), fx = x, fy = y; s > 0; s--) {
      if (rng.chance(0.35)) a += (rng.next() - 0.5) * 1.5;
      fx += Math.cos(a); fy += Math.sin(a); x = Math.round(fx); y = Math.round(fy);
      if (!on(x, y)) break;
      p.shadeAt(x, y, s < 5 ? 1 : 2);
      if (rng.chance(0.3) && on(x, y + 1)) p.shadeAt(x, y + 1, -1);
      if (rng.chance(0.06)) for (let q = 0; q < 5; q++) if (on(x + q, y - q)) p.shadeAt(x + q, y - q, 1);
    }
  }
  // Crumbs of plaster and grit in the corners.
  for (let i = 0; i < edge.length * 0.35 * k.grime; i++) {
    const [x, y] = at(edge);
    if (!on(x, y) || m.dist[y * W + x] > 9) continue;
    p.shadeAt(x, y, -1);
    if (rng.chance(0.4) && on(x + 1, y)) p.shadeAt(x + 1, y, -1);
    if (on(x, y + 1)) p.shadeAt(x, y + 1, 1);
  }
}

/** Light comes from the upper left, so the wide shadow is below faces and to the right of walls. */
function contact(p: Px, m: RoomMap): void {
  const wall = (x: number, y: number): boolean => !m.isWalk(x, y);
  for (let ty = 0; ty < m.h; ty++) for (let tx = 0; tx < m.w; tx++) {
    if (!m.isWalk(tx, ty)) continue;
    const X = tx * TILE, Y = ty * TILE;
    if (wall(tx, ty - 1)) p.shade(X, Y, 16, 1, 2).shade(X, Y + 1, 16, 2, 1).shade(X, Y + 3, 16, 2, 1, 8).shade(X, Y + 5, 16, 2, 1, 4).shade(X, Y + 7, 16, 1, 1, 2);
    if (wall(tx - 1, ty)) p.shade(X, Y, 1, 16, 2).shade(X + 1, Y, 1, 16, 1).shade(X + 2, Y, 2, 16, 1, 8).shade(X + 4, Y, 2, 16, 1, 4);
    if (wall(tx + 1, ty)) p.shade(X + 15, Y, 1, 16, 1).shade(X + 13, Y, 2, 16, 1, 6);
    if (wall(tx, ty + 1)) p.shade(X, Y + 15, 16, 1, 1).shade(X, Y + 14, 16, 1, 1, 8);
  }
}
