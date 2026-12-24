// Circuit terminals: turn tiles to carry current from the source to the output.
import type { TerminalId } from './types';

export type TileKind = 'empty' | 'straight' | 'corner' | 'tee' | 'source' | 'sink';
export interface Board {
  w: number; h: number;
  kinds: TileKind[];
  /** Quarter turns clockwise at the start. */
  start: number[];
}
/** Bits: 1 north, 2 east, 4 south, 8 west, before turning. */
const BASE: Record<TileKind, number> = { empty: 0, straight: 0b0101, corner: 0b0011, tee: 0b0111, source: 0b0010, sink: 0b1000 };
const turn = (bits: number, q: number): number => { const t = ((q % 4) + 4) % 4; return ((bits << t) | (bits >> (4 - t))) & 15; };

/** Open sides of a tile. Source and sink never turn. */
export function sides(board: Board, turns: number[], i: number): number {
  const kind = board.kinds[i];
  return kind === 'source' || kind === 'sink' ? BASE[kind] : turn(BASE[kind], turns[i]);
}

/** Indexes that carry current, in order of distance from the source. */
export function trace(board: Board, turns: number[]): number[] {
  const start = board.kinds.indexOf('source');
  const seen = new Set([start]);
  const queue = [start];
  const steps: [number, number, number, number][] = [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const x = i % board.w, y = Math.floor(i / board.w);
    const open = sides(board, turns, i);
    for (const [bit, dx, dy, back] of steps) {
      const nx = x + dx, ny = y + dy;
      if (!(open & bit) || nx < 0 || ny < 0 || nx >= board.w || ny >= board.h) continue;
      const j = ny * board.w + nx;
      if (!seen.has(j) && sides(board, turns, j) & back) { seen.add(j); queue.push(j); }
    }
  }
  return queue;
}
export const isSolved = (board: Board, turns: number[]): boolean => trace(board, turns).includes(board.kinds.indexOf('sink'));

/** '>' source, 'O' output, '|' straight, 'L' corner, 'T' tee, '.' empty. Digits below give starting turns. */
function parse(rows: string[], turns: string[]): Board {
  const kinds = rows.join('').split('').map((c): TileKind =>
    ({ '>': 'source', O: 'sink', '|': 'straight', L: 'corner', T: 'tee', '.': 'empty' } as const)[c as '>']!);
  return { w: rows[0].length, h: rows.length, kinds, start: turns.join('').split('').map(Number) };
}
export const BOARDS: Record<TerminalId, Board> = {
  laser: parse(['>LL.', 'LLL|', '|TLL', 'LL|O'], ['0100', '2130', '0212', '1100']),
  grid: parse(['LL|L.', '>LTLL', 'L|LT|', '.LLLO'], ['10120', '02031', '21300', '01320']),
  pump: parse(['.LL|L.', '>TLL|L', 'LL|TLL', '|LTL|L', 'LL|LLO'], ['010210', '032013', '211302', '023101', '130210']),
};
