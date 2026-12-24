// The dark wall at the left of the title, pause and game-over screens: the near side of a doorway, unlit,
// with its edge worn into the picture by a few columns of dither.
import type { Paint } from './paint';
import { grain } from './paint';

export function wall(p: Paint, w: number, seed = 1): void {
  p.rect(0, 0, w - 18, 270, 'ink');
  // Broken edge: hard steps, each reaching in by a different amount on every course of blocks.
  for (let y = 0; y < 270; y += 18) {
    const k = Math.floor(grain(y, 1, seed) * 5) * 2;
    p.rect(w - 18, y, 6 + k, 18, 'ink').dither(w - 12 + k, y, 6, 18, 'ink', 12).dither(w - 6 + k, y, 5, 18, 'ink', 7).dither(w - 1 + k, y, 4, 18, 'ink', 3);
  }
  // Block courses, barely there.
  for (let y = 17; y < 270; y += 18) for (let x = (Math.floor(y / 18) % 2) * 14; x < w - 24; x += 28) if (grain(x, y, seed) > 0.45) p.rect(x, y, 8 + Math.floor(grain(x, y, 4) * 14), 1, 'black');
  for (let i = 0; i < 26; i++) p.px(4 + Math.floor(grain(i, 2, seed) * (w - 30)), Math.floor(grain(i, 3, seed) * 270), 'coal');
}
