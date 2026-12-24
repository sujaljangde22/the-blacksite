// Shared shapes for props. Everything stands under one light from the upper left: top faces are lightest,
// fronts carry the material's middle tone, right edges and undersides are darkest.
import { Px, type C } from './env-px';

/** highlight, light, middle, dark */
export type Ramp = readonly [C, C, C, C];
export const ENAMEL: Ramp = ['bone', 'frost', 'mist', 'haze'];
export const STEEL: Ramp = ['frost', 'mist', 'haze', 'steel'];
export const BLUE: Ramp = ['mist', 'haze', 'steel', 'slate'];
export const NAVY: Ramp = ['haze', 'steel', 'slate', 'navy'];
export const IRON: Ramp = ['bone', 'iron3', 'iron2', 'iron1'];
export const DARK: Ramp = ['iron3', 'iron2', 'iron1', 'iron0'];
export const WOOD: Ramp = ['skin2', 'skin1', 'amber1', 'amber0'];
export const CARD: Ramp = ['bone', 'skin2', 'skin1', 'amber0'];
export const PAINT: Ramp = ['skin2', 'amber1', 'amber1', 'amber0'];
export const GREEN: Ramp = ['bone', 'moss2', 'moss1', 'moss0'];
export const RED: Ramp = ['skin2', 'skin1', 'red1', 'red0'];
export const CONCRETE: Ramp = ['bone', 'iron3', 'iron2', 'iron1'];

/** A block: top face of height `top`, then a front of height `front`. */
export function box(p: Px, x: number, y: number, w: number, top: number, front: number, r: Ramp): Px {
  if (top > 0) p.rect(x, y, w, top, r[1]).hl(x, y, w, r[0]).vl(x, y, top, r[0]).vl(x + w - 1, y + 1, top - 1, r[2]);
  p.rect(x, y + top, w, front, r[2]).hl(x, y + top, w, r[0]).vl(x, y + top + 1, front - 1, r[1]).vl(x + w - 1, y + top, front, r[3]).hl(x + 1, y + top + front - 1, w - 1, r[3]);
  return p;
}
/** A raised or sunken panel. */
export function panel(p: Px, x: number, y: number, w: number, h: number, r: Ramp, sunken = false): Px {
  return p.rect(x, y, w, h, r[2]).hl(x, y, w, r[sunken ? 3 : 0]).vl(x, y, h, r[sunken ? 3 : 1]).hl(x, y + h - 1, w, r[sunken ? 1 : 3]).vl(x + w - 1, y, h, r[sunken ? 1 : 3]);
}
/** Upright cylinder with an oval top. */
export function drum(p: Px, x: number, y: number, w: number, lid: number, h: number, r: Ramp): Px {
  const half = lid >> 1;
  for (let i = 0; i < w; i++) {
    const t = i / (w - 1), c = t < 0.08 ? r[2] : t < 0.2 ? r[1] : t < 0.32 ? r[0] : t < 0.5 ? r[1] : t < 0.8 ? r[2] : r[3];
    const u = (i - (w - 1) / 2) / (w / 2), drop = Math.round(half * Math.sqrt(Math.max(0, 1 - u * u)));
    p.vl(x + i, y + half, h - half * 2 + drop, c);
  }
  p.oval(x, y, w, lid, r[1]).ring(x, y, w, lid, r[0]);
  return p;
}
/** Dark tube screen; `on` fills it with a lit picture tone. */
export function screen(p: Px, x: number, y: number, w: number, h: number, on: boolean): Px {
  p.rect(x, y, w, h, on ? 'teal0' : 'black');
  if (!on) { p.line(x + 1, y + Math.min(3, h - 1), x + Math.min(4, w - 1), y, 'navy').set(x + w - 2, y + h - 2, 'coal'); return p; }
  return p.hl(x, y, w, 'teal1');
}
/** Marks for a page of writing: short dark dashes. */
export function lines(p: Px, x: number, y: number, w: number, n: number, c: C, seed = 1): Px {
  for (let j = 0; j < n; j++) p.hl(x, y + j * 2, w - ((j * 7 + seed * 3) % Math.max(2, w >> 1)), c);
  return p;
}
export const sprite = (w: number, h: number, draw: (p: Px) => void, outline = true): Px => { const p = new Px(w, h); draw(p); return outline ? p.outline() : p; };
