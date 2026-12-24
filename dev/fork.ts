// A private copy of a running world, so the bot can look ahead without touching the real game.
import { World } from '../src/core/world';

const OWN = new Set(['ctx', 'random', 'zoneOn', 'rooms', 'opts']);
export function fork(w: World): World {
  const src = w as unknown as Record<string, unknown>;
  const rooms = src.rooms as ConstructorParameters<typeof World>[0];
  const copy = new World(rooms, { fresh: JSON.parse(JSON.stringify(w.state)) }, { relaxed: (src.opts as { relaxed: boolean }).relaxed });
  const seen = new Map<object, unknown>();
  // Room data never changes, so it is shared.
  for (const r of Object.values(rooms)) {
    seen.set(r, r);
    for (const list of [r.objects, r.drones, r.cameras, r.lights, r.decor]) { seen.set(list, list); for (const o of list as object[]) seen.set(o, o); }
  }
  const clone = (v: unknown): unknown => {
    if (typeof v !== 'object' || v === null) return v;
    if (seen.has(v)) return seen.get(v);
    if (v instanceof Map) { const m = new Map(); seen.set(v, m); for (const [k, x] of v) m.set(k, clone(x)); return m; }
    if (v instanceof Set) { const s = new Set(); seen.set(v, s); for (const x of v) s.add(clone(x)); return s; }
    if (ArrayBuffer.isView(v)) { const a = (v as Uint8Array).slice(); seen.set(v, a); return a; }
    if (Array.isArray(v)) { const a: unknown[] = []; seen.set(v, a); for (const x of v) a.push(clone(x)); return a; }
    const o = Object.create(Object.getPrototypeOf(v)) as Record<string, unknown>;
    seen.set(v, o);
    for (const k of Object.keys(v)) o[k] = clone((v as Record<string, unknown>)[k]);
    return o;
  };
  for (const k of Object.keys(src)) if (!OWN.has(k)) (copy as unknown as Record<string, unknown>)[k] = clone(src[k]);
  return copy;
}
