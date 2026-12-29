// Decor catalogue: every DECOR key, its variants, and the live frames used while its zone has power.
import { DECOR, TILE, type DecorKey, type RoomId } from '../core/types';
import { hash, type Atlas, type Px } from './env-px';
import { labDecor } from './env-decor-lab';
import { officeDecor } from './env-decor-office';
import { securityDecor } from './env-decor-security';
import { storageDecor } from './env-decor-storage';
import { wallDecor } from './env-decor-wall';

export interface DecorSprite {
  /** Frame without power (or the only frame). */
  still: string;
  /** Frames while its zone is lit. Empty = never changes. */
  live: string[];
  /** Frames once the reactor has been restarted. */
  hot: string[];
  fps: number;
  /** Sprite corner relative to the corner of the footprint, in pixels. */
  dx: number; dy: number;
  w: number; h: number;
  only?: RoomId;
}
export type AddDecor = (key: DecorKey, px: Px, o?: { on?: Px[]; hot?: Px[]; fps?: number; dx?: number; dy?: number; only?: RoomId }) => void;

/** Which of `n` variants RoomView shows for a piece at tile x,y. */
export const variantAt = (key: DecorKey, x: number, y: number, n: number): number => Math.floor(hash(x, y, key.length * 7 + 3) * n);
/**
 * Variants for one room, ordered so that each listed tile gets the picture named for it. The list is kept long, so a
 * piece that has been moved nearly always falls on `rest` and loses its special picture instead of showing a wrong one.
 */
export function placed(key: DecorKey, rest: Px, at: readonly (readonly [x: number, y: number, px: Px])[]): Px[] {
  for (let n = at.length * 6; n < 600; n++) {
    const list: Px[] = new Array<Px>(n).fill(rest), taken = new Map<number, Px>();
    if (!at.every(([x, y, px]) => { const i = variantAt(key, x, y, n); if ((taken.get(i) ?? px) !== px) return false; taken.set(i, px); list[i] = px; return true; })) continue;
    return list;
  }
  return [rest];
}

export const DECOR_SPRITES: Partial<Record<DecorKey, DecorSprite[]>> = {};
/** Pieces that join up with neighbours of the same kind; variants are indexed by which sides connect (N1 E2 S4 W8). */
export const JOINED: ReadonlySet<DecorKey> = new Set<DecorKey>(['glassWall', 'cage', 'railing', 'coolantChannel']);

export function addDecor(atlas: Atlas): void {
  /** The same picture listed twice is only stored once. */
  const stored = new Map<Px, string>();
  const add: AddDecor = (key, px, o = {}) => {
    const def = DECOR[key], list = (DECOR_SPRITES[key] ??= []), name = stored.get(px) ?? `${key}/${list.length}`;
    if (!stored.has(px)) { atlas.add(name, px); stored.set(px, name); }
    const frames = (list: Px[] | undefined, tag: string): string[] => (list ?? []).map((f, i) => { atlas.add(`${name}/${tag}${i}`, f); return `${name}/${tag}${i}`; });
    const live = frames(o.on, 'on'), hot = frames(o.hot, 'hot');
    const flat = def.layer === 'floor' || def.layer === 'wall';
    list.push({
      still: name, live, hot, fps: o.fps ?? 4, w: px.w, h: px.h, only: o.only,
      dx: o.dx ?? Math.floor((def.w * TILE - px.w) / 2),
      dy: o.dy ?? (flat ? Math.floor((def.h * TILE - px.h) / 2) : def.h * TILE - px.h),
    });
  };
  for (const k of Object.keys(DECOR_SPRITES)) delete DECOR_SPRITES[k as DecorKey];
  labDecor(add);
  officeDecor(add);
  storageDecor(add);
  securityDecor(add);
  wallDecor(add);
}
