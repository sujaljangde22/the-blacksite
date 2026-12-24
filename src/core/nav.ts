import { TILE, type Vec } from './types';

type Passable = (tx: number, ty: number) => boolean;

/** Shortest walkable route between two pixel positions as tile centres, or null. Diagonals only where both sides are clear. */
export function findPath(w: number, h: number, pass: Passable, from: Vec, to: Vec): Vec[] | null {
  const sx = Math.floor(from.x / TILE), sy = Math.floor(from.y / TILE);
  let gx = Math.floor(to.x / TILE), gy = Math.floor(to.y / TILE);
  if (!pass(gx, gy)) {
    const near = nearestOpen(w, h, pass, gx, gy, 3);
    if (!near) return null;
    [gx, gy] = near;
  }
  const start = sy * w + sx, goal = gy * w + gx;
  if (start === goal) return [{ x: (gx + 0.5) * TILE, y: (gy + 0.5) * TILE }];
  const g = new Float32Array(w * h).fill(Infinity);
  const prev = new Int32Array(w * h).fill(-1);
  const done = new Uint8Array(w * h);
  const heapK: number[] = [], heapV: number[] = [];
  const push = (k: number, v: number) => {
    let i = heapK.length; heapK.push(k); heapV.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (heapK[p] <= k) break; heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p; }
    heapK[i] = k; heapV[i] = v;
  };
  const pop = (): number => {
    const top = heapV[0], k = heapK.pop()!, v = heapV.pop()!;
    const n = heapK.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && heapK[c + 1] < heapK[c]) c++;
        if (heapK[c] >= k) break;
        heapK[i] = heapK[c]; heapV[i] = heapV[c]; i = c;
      }
      heapK[i] = k; heapV[i] = v;
    }
    return top;
  };
  const est = (x: number, y: number) => { const a = Math.abs(x - gx), b = Math.abs(y - gy); return Math.max(a, b) + 0.414 * Math.min(a, b); };
  g[start] = 0; push(est(sx, sy), start);
  while (heapK.length > 0) {
    const i = pop();
    if (i === goal) break;
    if (done[i]) continue;
    done[i] = 1;
    const x = i % w, y = (i / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !pass(nx, ny)) continue;
      if (dx && dy && (!pass(x + dx, y) || !pass(x, y + dy))) continue;
      const j = ny * w + nx, c = g[i] + (dx && dy ? 1.414 : 1);
      if (c < g[j]) { g[j] = c; prev[j] = i; push(c + est(nx, ny), j); }
    }
  }
  if (prev[goal] < 0) return null;
  const out: Vec[] = [];
  for (let i = goal; i !== start && i >= 0; i = prev[i]) out.push({ x: ((i % w) + 0.5) * TILE, y: (((i / w) | 0) + 0.5) * TILE });
  return out.reverse();
}
export function nearestOpen(w: number, h: number, pass: Passable, x: number, y: number, max: number): [number, number] | null {
  let best: [number, number] | null = null, bestD = Infinity;
  for (let j = Math.max(0, y - max); j <= Math.min(h - 1, y + max); j++) for (let i = Math.max(0, x - max); i <= Math.min(w - 1, x + max); i++) {
    const d = (i - x) ** 2 + (j - y) ** 2;
    if (d < bestD && pass(i, j)) { best = [i, j]; bestD = d; }
  }
  return best;
}
