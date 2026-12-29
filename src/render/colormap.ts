// How light changes colour. Instead of multiplying and hoping the result lands near the palette, every
// palette colour has a written-out answer for each step of light under each kind of light. The shader only
// looks the answer up, so nothing off-palette can appear and neighbouring pixels never flip hue.
import { PALETTE, type ColorName } from '../art/palette';

export const NAMES = Object.keys(PALETTE) as ColorName[];
/** Light steps: 0 darkness, 1 gloom, 2 shadow in a lit room, 3 lit, 4 as painted, 5 directly under a lamp. */
export const STEPS = 6;
export const TINTS = ['cold', 'white', 'warm', 'red', 'teal', 'coneCalm', 'coneWary', 'coneAlarm', 'amber'] as const;
export type Tint = (typeof TINTS)[number];

/** One step darker, keeping the material readable: metals stay grey-blue, signals keep their hue. */
const DOWN: Record<ColorName, ColorName> = {
  ink: 'ink', black: 'ink', coal: 'black', navy: 'coal', slate: 'navy', steel: 'slate', haze: 'steel', mist: 'haze', frost: 'mist',
  teal0: 'coal', teal1: 'teal0', cyan: 'teal1', glow: 'cyan',
  amber0: 'black', amber1: 'amber0', amber2: 'amber1', amber3: 'amber2',
  red0: 'black', red1: 'red0', red2: 'red1', red3: 'red2',
  iron0: 'black', iron1: 'iron0', iron2: 'iron1', iron3: 'iron2', bone: 'iron3', white: 'frost',
  skin1: 'amber0', skin2: 'skin1', moss0: 'coal', moss1: 'moss0', moss2: 'moss1',
};
/** Directly under a lamp. Darkest tones stay put so shapes keep their outlines. */
const UP: Record<ColorName, ColorName> = {
  ink: 'ink', black: 'black', coal: 'navy', navy: 'slate', slate: 'steel', steel: 'haze', haze: 'mist', mist: 'frost', frost: 'white',
  teal0: 'teal1', teal1: 'cyan', cyan: 'cyan', glow: 'glow',
  amber0: 'amber1', amber1: 'amber1', amber2: 'amber2', amber3: 'amber3',
  red0: 'red1', red1: 'red1', red2: 'red2', red3: 'red3',
  iron0: 'iron1', iron1: 'iron2', iron2: 'iron3', iron3: 'iron3', bone: 'white', white: 'white',
  skin1: 'skin2', skin2: 'skin2', moss0: 'moss1', moss1: 'moss2', moss2: 'moss2',
};
/** Light a colour gives off by itself: the lowest step it can be drawn at, whatever the darkness. */
export const SELF_LIT: Partial<Record<ColorName, number>> = {
  glow: 4, cyan: 3, amber3: 4, amber2: 3, red3: 4, red2: 3, white: 2,
};

/** Perceived lightness 0..1 (the L of OKLab). */
function lightness(n: ColorName): number {
  const [r, g, b] = [16, 8, 0].map((s) => { const c = ((PALETTE[n] >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
}
const LIGHTNESS = Object.fromEntries(NAMES.map((n) => [n, lightness(n)])) as Record<ColorName, number>;

/** Tones a coloured light may use, darkest to lightest. Bright cyan, amber and red stay reserved for things that mean something. */
const RAMPS: Partial<Record<Tint, ColorName[]>> = {
  warm: ['ink', 'black', 'iron0', 'amber0', 'skin1', 'skin2', 'amber3', 'white'],
  red: ['ink', 'black', 'red0', 'red1', 'red2'],
  // Quarantine beacons. No bright amber here: that tone belongs to a drone that is getting suspicious.
  amber: ['ink', 'black', 'amber0', 'amber1', 'skin2', 'amber3'],
  teal: ['ink', 'black', 'coal', 'teal0', 'teal1', 'haze', 'mist', 'frost', 'white'],
  coneCalm: ['ink', 'teal0', 'teal1', 'cyan', 'glow', 'white'],
  coneWary: ['ink', 'amber0', 'amber1', 'amber2', 'amber3', 'white'],
  coneAlarm: ['ink', 'red0', 'red1', 'red2', 'red3', 'white'],
};
/** Colours with a hue of their own keep it under tinted room light. */
const COLOURED = new Set<ColorName>(['teal0', 'teal1', 'cyan', 'glow', 'amber0', 'amber1', 'amber2', 'amber3', 'red0', 'red1', 'red2', 'red3', 'skin1', 'skin2']);

const chain = (n: ColorName, steps: number): ColorName => {
  for (; steps < 0; steps++) n = DOWN[n];
  for (; steps > 0; steps--) n = UP[n];
  return n;
};

/** Shadow turns grey materials blue. The hue changes at the same step where the player starts to count as lit. */
const CHILL: Partial<Record<ColorName, ColorName>> = { iron0: 'navy', iron1: 'slate', iron2: 'steel', iron3: 'haze' };

export function lit(src: ColorName, tint: Tint, step: number): ColorName {
  const plain = chain(src, step - 4);
  if (tint === 'cold') return step <= 2 ? CHILL[plain] ?? plain : plain;
  if (tint === 'white') return plain;
  if ((tint === 'warm' || tint === 'teal' || tint === 'amber') && COLOURED.has(src)) return plain;
  const L = LIGHTNESS[plain] + (tint.startsWith('cone') ? 0.045 : tint === 'red' ? (step <= 2 ? -0.02 : -0.13) : tint === 'amber' ? 0.04 : 0.01);
  let best: ColorName = 'ink', bestD = Infinity;
  for (const c of RAMPS[tint]!) {
    const d = Math.abs(LIGHTNESS[c] - L);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

/** Rows of the texture: the answers, then the finder. */
export const TABLE_ROWS = TINTS.length * STEPS + 1024;
let pixels: Uint8Array | null = null;

/**
 * RGBA pixels, one column per palette colour, STEPS rows per tint. Alpha of the first row carries SELF_LIT.
 * Below that comes the finder: which palette colour a painted pixel is, by the top five bits of its red (column),
 * green and blue (row). One look there replaces comparing every pixel with all 32 colours. The same for every room, so made once.
 */
export function colormapPixels(): Uint8Array {
  if (pixels) return pixels;
  const out = new Uint8Array(NAMES.length * TABLE_ROWS * 4);
  TINTS.forEach((t, ti) => {
    for (let s = 0; s < STEPS; s++) NAMES.forEach((n, i) => {
      const v = PALETTE[lit(n, t, s)], o = ((ti * STEPS + s) * NAMES.length + i) * 4;
      out[o] = v >> 16; out[o + 1] = (v >> 8) & 255; out[o + 2] = v & 255;
      out[o + 3] = ti === 0 && s === 0 ? (SELF_LIT[n] ?? 0) * 32 : 255;
    });
  });
  const rgb = NAMES.map((n) => [PALETTE[n] >> 16, (PALETTE[n] >> 8) & 255, PALETTE[n] & 255]);
  const first = TINTS.length * STEPS;
  for (let b = 0; b < 32; b++) for (let g = 0; g < 32; g++) for (let r = 0; r < 32; r++) {
    let best = 0, near = Infinity;
    rgb.forEach(([pr, pg, pb], i) => {
      // A palette colour always owns the cell it falls in; anything else goes to the nearest one.
      const own = pr >> 3 === r && pg >> 3 === g && pb >> 3 === b;
      const d = own ? -1 : (pr - r * 8 - 4) ** 2 + (pg - g * 8 - 4) ** 2 + (pb - b * 8 - 4) ** 2;
      if (d < near) { near = d; best = i; }
    });
    const o = ((first + b * 32 + g) * NAMES.length + r) * 4;
    out[o] = best; out[o + 3] = 255;
  }
  pixels = out;
  return out;
}
