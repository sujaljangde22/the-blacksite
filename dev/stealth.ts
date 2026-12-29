// Finds a way across a patrolled room that no drone or camera ever sees, or shows that there is none.
import { CAMERA, NOISE, ORDERLY, PORTER, SENSE } from '../src/core/config';
import { angleDiff, canSee } from '../src/core/sight';
import { TILE } from '../src/core/types';
import { NO_INPUT, type World } from '../src/core/world';
import { fork } from './fork';

/** Seconds per tile: a little under walking pace, and a little under running pace. */
export const DT = 0.25, DT_RUN = 0.15;
interface Eye { x: number; y: number; facing: number; fov: number; lit: number; dark: number; near: number }

export interface Crossing { ok: boolean; seconds: number; waited: number; path: [number, number][] }
export interface Options { limit?: number; /** Seconds the far end must also stay unseen. */ stay?: number; /** Extra pixels of care. */ margin?: number; run?: boolean }

/** Search over place and time. The player is parked out of the world while a copy of it runs ahead. */
export function cross(real: World, from: [number, number], to: [number, number][], { limit = 60, stay = 0, margin = 6, run = false }: Options = {}): Crossing {
  const DT = run ? DT_RUN : 0.25;
  const w = fork(real), g = w.grid, n = g.w * g.h, layers = Math.ceil((limit + stay) / DT);
  Object.assign(w.player, { x: -4000, y: -4000, hiddenIn: 'nowhere', aim: null });
  const goals = to.map(([x, y]) => y * g.w + x);
  const prev: Int32Array[] = [], held = new Map<number, number>();
  let here = new Set([from[1] * g.w + from[0]]);
  const moving = w.room.lights.some((l) => l.rotor), cache = new Map<number, boolean>();
  const glass = new Set(w.room.objects.flatMap((o) => (o.kind === 'debris' ? Array.from({ length: o.w * o.h }, (_, k) => (o.y + Math.floor(k / o.w)) * g.w + o.x + (k % o.w)) : [])));
  let lit = '';
  for (let t = 1; t <= layers; t++) {
    for (let k = 0; k < Math.round(DT * 60); k++) w.step(NO_INPUT, 1 / 60);
    w.over = null;
    w.drain();
    const now = Object.values(w.state.zones).join() + g.version;
    if (moving || now !== lit) { cache.clear(); lit = now; }
    const eyes: Eye[] = [
      ...w.drones.filter((d) => d.awake > 0.5).map((d) => { const s = d.type === 'orderly' ? ORDERLY : PORTER; return { x: d.x, y: d.y, facing: d.facing, fov: s.fov, lit: s.lit, dark: s.dark, near: d.type === 'porter' ? (run ? 72 : 58) : run ? 48 : 40 }; }),
      ...w.cameras.filter((c) => c.on).map((c) => ({ x: c.cone[0], y: c.cone[1], facing: c.facing, fov: CAMERA.fov, lit: CAMERA.lit, dark: CAMERA.dark, near: 0 })),
    ];
    const seen = (i: number): boolean => {
      const px = ((i % g.w) + 0.5) * TILE, py = (((i / g.w) | 0) + 0.5) * TILE;
      for (const e of eyes) {
        const d = Math.hypot(px - e.x, py - e.y);
        // Close enough to hear walking.
        if (d < e.near || (e.near && glass.has(i) && d < NOISE.debris + 2 * TILE)) return true;
        if (d > e.lit + margin) continue;
        let isLit = cache.get(i);
        if (isLit === undefined) cache.set(i, (isLit = w.lightAt(px, py) >= SENSE.litAt - 0.04));
        if (d <= (isLit ? e.lit : e.dark) + margin && Math.abs(angleDiff(Math.atan2(py - e.y, px - e.x), e.facing)) <= ((e.fov + 10) * Math.PI) / 360 && canSee(g, e.x, e.y, px, py)) return true;
      }
      return false;
    };
    const next = new Set<number>(), back = new Int32Array(n).fill(-1);
    // Standing still first, so a path only moves when it must.
    for (const i of here) if (!g.solid(i % g.w, (i / g.w) | 0) && !seen(i)) { next.add(i); back[i] = i; }
    for (const i of here) {
      const x = i % g.w, y = (i / g.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (y + dy) * g.w + x + dx;
        if (next.has(j) || g.solid(x + dx, y + dy) || seen(j)) continue;
        next.add(j); back[j] = i;
      }
    }
    prev.push(back);
    here = next;
    if (here.size === 0) break;
    for (const goal of goals) {
      const h = here.has(goal) ? (held.get(goal) ?? 0) + 1 : 0;
      held.set(goal, h);
      if (h === 0 || (h - 1) * DT < stay) continue;
      const path: [number, number][] = [];
      let i = goal, waited = 0;
      for (let k = prev.length - h; k >= 0; k--) { path.push([i % g.w, (i / g.w) | 0]); const p = prev[k][i]; if (p === i) waited += DT; i = p; }
      return { ok: true, seconds: path.length * DT, waited, path: path.reverse() };
    }
  }
  return { ok: false, seconds: limit, waited: 0, path: [] };
}
