// The only 32 colours in the game. Art, light and interface all use these names.
export const PALETTE = {
  ink: 0x05070a, black: 0x0a0e14, coal: 0x111821,
  navy: 0x1a2633, slate: 0x263849, steel: 0x3a5368, haze: 0x5b7a8f, mist: 0x8fb0bf, frost: 0xc4d9de,
  teal0: 0x0f3640, teal1: 0x1b5e6b, cyan: 0x2fa3ad, glow: 0x7fe3dc,
  amber0: 0x3d2614, amber1: 0x7a4a1c, amber2: 0xd98e32, amber3: 0xf5cf7a,
  red0: 0x2b0d14, red1: 0x5c1a22, red2: 0xc8343c, red3: 0xff7a6b,
  iron0: 0x1d2126, iron1: 0x343b42, iron2: 0x5a646c, iron3: 0x8e9aa3, bone: 0xd7dee0, white: 0xf4f7f2,
  skin1: 0x6e4638, skin2: 0xb98468,
  moss0: 0x21352f, moss1: 0x47685a, moss2: 0x8dae93,
} as const;
export type ColorName = keyof typeof PALETTE;
export const css = (name: ColorName): string => `#${PALETTE[name].toString(16).padStart(6, '0')}`;
