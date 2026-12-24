import { describe, expect, it } from 'vitest';
import { BOARDS, isSolved, trace, type Board } from '../src/core/circuit';

/** Depth-first search over paths from the source, choosing any turn that continues the path. */
export function solve(board: Board): number[] | null {
  const n = board.kinds.length;
  const bitsOf = (i: number, q: number) => {
    const base = { empty: 0, straight: 5, corner: 3, tee: 7, source: 2, sink: 8 }[board.kinds[i]];
    return ((base << q) | (base >> (4 - q))) & 15;
  };
  const step = [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]] as const;
  const turns = [...board.start];
  const visit = (i: number, enter: number, seen: Set<number>): boolean => {
    if (board.kinds[i] === 'sink') return (8 & enter) !== 0;
    const options = board.kinds[i] === 'source' ? [0] : [0, 1, 2, 3];
    for (const q of options) {
      const bits = bitsOf(i, q);
      if (enter && !(bits & enter)) continue;
      for (const [bit, dx, dy, back] of step) {
        const x = (i % board.w) + dx, y = Math.floor(i / board.w) + dy, j = y * board.w + x;
        if (!(bits & bit) || bit === enter || x < 0 || y < 0 || x >= board.w || y >= board.h || seen.has(j)) continue;
        turns[i] = q;
        if (visit(j, back, new Set([...seen, j]))) return true;
      }
    }
    return false;
  };
  const s = board.kinds.indexOf('source');
  return visit(s, 0, new Set([s])) && turns.length === n ? turns : null;
}

describe('circuit terminals', () => {
  for (const [id, board] of Object.entries(BOARDS)) {
    it(`${id}: starts unsolved and can be solved`, () => {
      expect(board.start).toHaveLength(board.kinds.length);
      expect(isSolved(board, board.start)).toBe(false);
      const turns = solve(board);
      expect(turns).not.toBeNull();
      expect(isSolved(board, turns!)).toBe(true);
      expect(trace(board, turns!).length).toBeGreaterThan(board.w);
    });
  }
});
