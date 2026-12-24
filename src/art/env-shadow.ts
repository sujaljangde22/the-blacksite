// Contact shadows on the floor: solid against the object, breaking up into dither as they reach away to the lower right.
import type { DecorKey } from '../core/types';
import type { Px } from './env-px';

export type ShadowShape = 'block' | 'round' | 'light' | 'none';
const SHAPES: Partial<Record<DecorKey, ShadowShape>> = {
  ivStand: 'light', chair: 'light', wheelchair: 'round', plant: 'round', barrel: 'round', tank: 'round', coolantTank: 'round', monitorCart: 'light',
  railing: 'light', cage: 'light', glassWall: 'light', turnstile: 'light', coreVessel: 'round', pillar: 'block', curtain: 'light', curtainRail: 'light', bench: 'light', trolley: 'light',
};
export const shadowOf = (key: DecorKey): ShadowShape => SHAPES[key] ?? 'block';

/** x,y,w,h is the footprint on the floor in pixels. */
export function castShadow(p: Px, x: number, y: number, w: number, h: number, shape: ShadowShape = 'block'): void {
  if (shape === 'none') return;
  if (shape === 'round') {
    p.oval(x + 1, y + h - Math.min(h, w * 0.7) + 3 | 0, w + 5, Math.min(h, w * 0.7) | 0, 'black', 5);
    p.oval(x, y + h - Math.min(h, w * 0.6) + 2 | 0, w + 2, Math.min(h, w * 0.6) | 0, 'black', 10);
    return;
  }
  if (shape === 'light') { p.oval(x + 1, y + h - 7, w + 2, 8, 'black', 7); return; }
  p.dither(x + w, y + 4, 2, h - 3, 'black', 11).dither(x + w + 2, y + 6, 3, h - 5, 'black', 6);
  p.hl(x + 1, y + h, w, 'black').dither(x + 1, y + h + 1, w + 3, 1, 'black', 8);
}
