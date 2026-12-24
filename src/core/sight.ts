// One line-of-sight calculation shared by detection, drawn cones and lighting.
import { TILE, type LightDef } from './types';

export interface SightGrid { w: number; h: number; opaque(tx: number, ty: number): boolean }

/** Distance in pixels a ray travels before an opaque tile, at most `range`. */
export function castRay(g: SightGrid, ox: number, oy: number, dx: number, dy: number, range: number): number {
  let tx = Math.floor(ox / TILE), ty = Math.floor(oy / TILE);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const stepX = dx === 0 ? Infinity : Math.abs(TILE / dx), stepY = dy === 0 ? Infinity : Math.abs(TILE / dy);
  let nextX = dx === 0 ? Infinity : ((dx > 0 ? (tx + 1) * TILE - ox : ox - tx * TILE)) / Math.abs(dx);
  let nextY = dy === 0 ? Infinity : ((dy > 0 ? (ty + 1) * TILE - oy : oy - ty * TILE)) / Math.abs(dy);
  for (;;) {
    let t: number;
    if (nextX < nextY) { t = nextX; nextX += stepX; tx += sx; } else { t = nextY; nextY += stepY; ty += sy; }
    if (t >= range) return range;
    if (g.opaque(tx, ty)) return t;
  }
}

export function canSee(g: SightGrid, ax: number, ay: number, bx: number, by: number): boolean {
  const d = Math.hypot(bx - ax, by - ay);
  return d < 1 || castRay(g, ax, ay, (bx - ax) / d, (by - ay) / d, d) >= d - 0.5;
}

/**
 * Visible area as a flat polygon [x0,y0,x1,y1,...]. Rays go to every wall corner in range plus an even spread,
 * so edges are crisp. With arc >= 2*PI it is a full circle; otherwise the origin is the first point.
 */
export function castFan(g: SightGrid, ox: number, oy: number, facing: number, arc: number, range: number, spread = 5): number[] {
  const full = arc >= Math.PI * 2 - 1e-6;
  const half = full ? Math.PI : arc / 2;
  const rel: number[] = [];
  const n = Math.max(6, Math.ceil((half * 2 * 180) / Math.PI / spread));
  for (let i = 0; i <= n; i++) if (!full || i < n) rel.push(-half + (2 * half * i) / n);
  const x0 = Math.max(0, Math.floor((ox - range) / TILE)), x1 = Math.min(g.w, Math.ceil((ox + range) / TILE));
  const y0 = Math.max(0, Math.floor((oy - range) / TILE)), y1 = Math.min(g.h, Math.ceil((oy + range) / TILE));
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const a = g.opaque(cx - 1, cy - 1), b = g.opaque(cx, cy - 1), c = g.opaque(cx - 1, cy), e = g.opaque(cx, cy);
    if (a === b && c === e && (a === c || (!a && !c))) continue; // flat edge or empty: no corner here
    if (a === c && b === e) continue;
    const px = cx * TILE - ox, py = cy * TILE - oy;
    if (px * px + py * py > range * range) continue;
    let r = Math.atan2(py, px) - facing;
    r = Math.atan2(Math.sin(r), Math.cos(r));
    for (const e2 of [-0.0008, 0.0008]) if (r + e2 > -half && r + e2 < half) rel.push(r + e2);
  }
  rel.sort((p, q) => p - q);
  const out: number[] = full ? [] : [ox, oy];
  for (const r of rel) {
    const dx = Math.cos(facing + r), dy = Math.sin(facing + r);
    const t = castRay(g, ox, oy, dx, dy, range);
    out.push(ox + dx * t, oy + dy * t);
  }
  return out;
}

export const angleDiff = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Brightness of a fixture at t = distance / radius. The drawn light uses the same curve. */
export const falloff = (t: number): number => (t >= 1 ? 0 : (1 - t * t) * (1 - t * 0.35));

/** Brightness multiplier of a rotating shield light in direction `angle`. */
export function rotorAt(light: LightDef, angle: number, time: number): number {
  if (!light.rotor) return 1;
  const phase = (((angle - time * light.rotor.speed) * light.rotor.blades) / (Math.PI * 2)) % 1;
  return ((phase + 1) % 1) < 0.5 ? 1 : 0.1;
}
