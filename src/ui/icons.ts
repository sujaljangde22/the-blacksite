// Small pictures of the things the player carries, plus the figure in the light and noise instrument.
import type { ItemId } from '../core/types';
import type { ColorName } from '../art/palette';
import type { Paint } from './paint';

type Ink = Partial<Record<string, ColorName>>;
const INK: Ink = { k: 'ink', b: 'bone', w: 'white', f: 'frost', m: 'mist', h: 'haze', s: 'steel', l: 'slate', n: 'navy', c: 'coal', '3': 'iron3', '2': 'iron2', '1': 'iron1', '0': 'iron0', o: 'skin2', u: 'skin1', t: 'teal1', g: 'moss1', G: 'moss2' };

const BOLT = ['.k3bbk.', 'k3bbb3k', 'k23332k', '.kk3k..', '..k3k..', '..k2k..', '..k3k..', '..k2k..', '..k3k..', '...k...'];
const BOLT_GONE = ['..sss..', '.s...s.', '.s...s.', '..s.s..', '..s.s..', '..s.s..', '..s.s..', '..s.s..', '..sss..', '.......'];
const CARD1 = ['.kkkkkkkkkkkk.', 'kbbbbbbbbbbbbk', 'kbsssbbbbbkbbk', 'kbslsbfffbkbbk', 'kbsssbbbbbkbbk', 'kbsssbffbbkbbk', 'kbbbbbbbbbbb3k', 'kllllllllllllk', 'k333333333333k', '.kkkkkkkkkkkk.'];
const CARD2 = ['.kkkkkkkkkkkk.', 'kbbbbbbbbbbbbk', 'kbsssbbbbkbkbk', 'kbslsbffbkbkbk', 'kbsssbbbbkbkbk', 'kbsssbffbkbkbk', 'kbbbbbbbbbbb3k', 'kkkkkkkkkkkkkk', 'k333333333333k', '.kkkkkkkkkkkk.'];
const WEDGE = ['..............', '.........kkkk.', '.......kkooook', '.....kkoooouuk', '...kkoooouuuuk', '.kkoooouuuuuuk', 'kooouuuuuuuuuk', 'kuuuuuuuuuuuuk', '.kkkkkkkkkkkk.', '..............'];
const FUSE = ['..............', '.kkkkkkkkkkkk.', 'k33kbbbbbbk33k', 'k3bkbkkkkbk3bk', 'k33kbkmmkbk33k', 'k22kbkkkkbk22k', 'k22k333333k22k', '.kkkkkkkkkkkk.', '..............', '..............'];
const ITEM: Record<ItemId, readonly string[]> = { card1: CARD1, card2: CARD2, wedge: WEDGE, fuse: FUSE };

/** 14x10. */
export const itemIcon = (p: Paint, id: ItemId, x: number, y: number): void => { p.art(x, y, ITEM[id], INK); };
/** 7x10. */
export const boltIcon = (p: Paint, x: number, y: number, held: boolean): void => {
  if (held) { p.art(x, y, BOLT, INK); return; }
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.art(x + dx, y + dy, BOLT_GONE, { s: 'ink' });
  p.art(x, y, BOLT_GONE, INK);
};

// The figure: standing, crouched, running. 9 wide, 15 tall, feet on the last row.
const STAND = ['...###...', '..#####..', '..#####..', '...###...', '..#####..', '.#######.', '.#######.', '.#.###.#.', '.#.###.#.', '...###...', '...###...', '...#.#...', '...#.#...', '...#.#...', '..##.##..'];
const SNEAK = ['.........', '.........', '.........', '.........', '.....###.', '....#####', '....#####', '..######.', '.######..', '.#####...', '.######..', '.##.####.', '..#...##.', '..##..#..', '...#.##..'];
const RUN = ['.....###.', '....#####', '....#####', '...####..', '..#####..', '.#######.', '##.####.#', '#..###..#', '...####..', '..##.##..', '.##...##.', '##.....#.', '#......#.', '.......##', '.........'];
export function figure(p: Paint, x: number, y: number, pose: 'idle' | 'sneak' | 'walk' | 'run', c: ColorName, edge: ColorName | null): void {
  const rows = pose === 'sneak' ? SNEAK : pose === 'run' ? RUN : STAND;
  if (edge) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.art(x + dx, y + dy, rows, { '#': edge });
  p.art(x, y, rows, { '#': c });
}

/** Toast marks, 9x9. */
export const MARK = {
  save: ['.........', '#########', '#.#.#.#.#', '#########', '#..#..#.#', '#########', '.........', '.........', '.........'],
  info: ['.........', '.........', '.........', '.........', '..#####..', '.........', '.........', '.........', '.........'],
  warn: ['....#....', '....#....', '...###...', '...#.#...', '..##.##..', '..##.##..', '.#######.', '.###.###.', '#########'],
  shut: ['..###....', '.#...#...', '.#...#...', '#######..', '#######..', '###.###..', '###.###..', '#######..', '.........'],
} as const;
