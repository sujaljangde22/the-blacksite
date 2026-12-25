// Circuit terminal: turn the pieces until current gets from the feed on one side to the output on the other.
// The board is drawn as copper on card. Live track carries moving light; turning a piece breaks it at once.
import type { SceneData } from '../contracts';
import type { ColorName } from '../art/palette';
import { sides, type Board } from '../core/circuit';
import { clamp, ease, easeInOut, FONT, Overlay, plate, type Press } from '../ui/kit';
import { grain, textWidth } from '../ui/paint';

const CELL = 28;
const TURN = 0.13;
const STEP = 0.045;
/** North, east, south, west as [bit, dx, dy, opposite bit]. */
const WAYS = [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]] as const;

export class Terminal extends Overlay {
  private id = '';
  private title = '';
  private board!: Board;
  private turns: number[] = [];
  /** Angle each piece is drawn at, in quarter turns; follows `turns`. */
  private shown: number[] = [];
  private cx = 0;
  private cy = 0;
  /** Steps from the source for live tiles, else -1, and when each one lit. */
  private depth: number[] = [];
  private litAt: number[] = [];
  private solvedAt = -1;

  constructor() { super('terminal'); }

  protected open(d: SceneData['terminal']): void {
    this.id = d.id;
    const v = this.ui.terminal(this.id);
    this.title = v.title; this.board = v.board; this.turns = [...v.turns]; this.shown = [...v.turns];
    this.litAt = v.turns.map(() => Infinity); this.depth = v.turns.map(() => -1);
    this.solvedAt = -1;
    this.spread(0.25);
    if (v.solved) this.solvedAt = 0.3;
    // Start on the first piece the current reaches.
    const s = this.board.kinds.indexOf('source');
    this.cx = Math.min(this.board.w - 1, (s % this.board.w) + 1); this.cy = Math.floor(s / this.board.w);
    this.sfx('uiOpen');
  }

  /** Works out which tiles are live; new ones light one after another, outward from the source. */
  private spread(delay = 0.04): void {
    const b = this.board, next = b.kinds.map(() => -1), s = b.kinds.indexOf('source');
    next[s] = 0;
    const queue = [s];
    for (let h = 0; h < queue.length; h++) {
      const i = queue[h], x = i % b.w, y = Math.floor(i / b.w), open = sides(b, this.turns, i);
      for (const [bit, dx, dy, back] of WAYS) {
        const nx = x + dx, ny = y + dy, j = ny * b.w + nx;
        if (!(open & bit) || nx < 0 || ny < 0 || nx >= b.w || ny >= b.h || next[j] >= 0) continue;
        if (sides(b, this.turns, j) & back) { next[j] = next[i] + 1; queue.push(j); }
      }
    }
    const fresh = queue.filter((i) => this.depth[i] < 0);
    const base = fresh.length ? Math.min(...fresh.map((i) => next[i])) : 0;
    next.forEach((d, i) => {
      if (d < 0) this.litAt[i] = Infinity;
      else if (this.depth[i] < 0) this.litAt[i] = this.t + delay + (d - base) * STEP;
    });
    this.depth = next;
  }
  private turn(): void {
    if (this.solvedAt >= 0) return;
    const i = this.cy * this.board.w + this.cx, k = this.board.kinds[i];
    if (k === 'empty' || k === 'source' || k === 'sink') { this.sfx('uiMove', { rate: 0.7 }); return; }
    this.ui.turnTile(this.id, i);
    this.sfx('tileTurn');
    const v = this.ui.terminal(this.id);
    this.turns = [...v.turns];
    // Always turn the short way round, clockwise.
    this.shown[i] = this.turns[i] - 1;
    this.spread(TURN);
    if (v.solved) this.solvedAt = this.t + TURN + Math.max(...this.depth) * STEP;
  }
  protected press(k: Press): void {
    if (k === 'back' || k === 'pause' || k === 'wrist') { this.close(); return; }
    if (this.solvedAt >= 0) { if (k === 'ok') this.close(null); return; }
    if (k === 'ok') this.turn();
    const x = clamp(this.cx + (k === 'right' ? 1 : k === 'left' ? -1 : 0), 0, this.board.w - 1);
    const y = clamp(this.cy + (k === 'down' ? 1 : k === 'up' ? -1 : 0), 0, this.board.h - 1);
    if (x !== this.cx || y !== this.cy) { this.cx = x; this.cy = y; this.sfx('uiMove'); }
  }

  protected draw(dt: number): void {
    const p = this.p, b = this.board;
    const won = this.solvedAt >= 0 ? this.t - this.solvedAt : -1;
    if (won >= 0 && won - dt < 0) this.sfx('circuitDone');
    if (won > 1.05) { this.close(null); this.solvedAt = Infinity; return; }
    const bw = b.w * CELL, bh = b.h * CELL;
    const w = bw + 48, h = bh + 62;
    const x = 470 - w + Math.round((1 - ease(this.t * 6)) * (w + 20)), y = Math.round((270 - h - 14) / 2);
    plate(p, x, y, w, h, 11);
    const wide = textWidth(this.title, FONT.head) > w - 32; // A long name drops to the small face rather than run off the plate.
    p.text(x + 16, y + (wide ? 12 : 7), this.title, 'mist', { font: wide ? FONT.text : FONT.head });
    p.rect(x + 14, y + 26, w - 28, 1, 'iron2');

    // Glass over the board.
    const gx = x + 24, gy = y + 33;
    p.rect(gx - 11, gy - 4, bw + 22, bh + 8, 'ink').rect(gx - 11, gy + bh + 4, bw + 22, 1, 'iron1');
    p.rect(gx - 10, gy - 3, bw + 20, bh + 6, 'black');
    for (let i = 0; i <= b.w; i++) for (let j = 0; j <= b.h; j++) p.px(gx + i * CELL, gy + j * CELL, 'slate');
    // Printed text left on the card: rows and columns.
    for (let j = 0; j < b.h; j++) p.text(gx - 9, gy + j * CELL + 11, String.fromCharCode(65 + j), 'slate');

    for (let i = 0; i < b.kinds.length; i++) {
      const tx = gx + (i % b.w) * CELL, ty = gy + Math.floor(i / b.w) * CELL;
      if (this.shown[i] !== this.turns[i]) { this.shown[i] = Math.min(this.turns[i], this.shown[i] + dt / TURN); if (Math.abs(this.turns[i] - this.shown[i]) < 0.02) this.shown[i] = this.turns[i]; }
      this.tile(i, tx, ty, won);
      if (this.solvedAt < 0) {
        const cx = i % b.w, cy = Math.floor(i / b.w);
        this.hot(`tile:${i}`, tx, ty, CELL, CELL, {
          enter: () => { if (cx !== this.cx || cy !== this.cy) { this.cx = cx; this.cy = cy; this.sfx('uiMove', { gain: 0.6 }); } },
          click: () => { this.cx = cx; this.cy = cy; this.turn(); },
        });
      }
    }
    if (this.solvedAt < 0) this.cursor(gx + this.cx * CELL, gy + this.cy * CELL);

    // Status line inside the plate.
    const sy = y + h - 18;
    if (won >= 0) p.text(x + (w >> 1), sy, 'Circuit closed', 'white', { align: 'center' });
    else p.text(x + (w >> 1), sy, 'Join the feed to the output', 'iron3', { align: 'center' });

    const hy = y + h + 6;
    if (this.solvedAt < 0) this.hint(x + 2, hy, this.key('use'), 'Turn', () => this.turn(), { edge: 'ink' });
    this.hint(x + w - 2, hy, 'Esc', 'Step away', () => this.close(), { right: true, edge: 'ink' });
  }

  private cursor(x: number, y: number): void {
    const p = this.p, n = 6, o = this.t % 1 < 0.5 ? 0 : 1;
    const x0 = x + 1 - o, y0 = y + 1 - o, x1 = x + CELL - 1 + o, y1 = y + CELL - 1 + o;
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      p.rect(sx > 0 ? cx : cx - n + 1, cy, n, 1, 'glow').rect(cx, sy > 0 ? cy : cy - n + 1, 1, n, 'glow');
    }
  }

  private tile(i: number, x: number, y: number, won: number): void {
    const p = this.p, b = this.board, kind = b.kinds[i];
    const mid = (CELL >> 1);
    const live = this.t >= this.litAt[i];
    if (kind === 'empty') {
      // A blank square: solder pads that go nowhere.
      for (let k = 0; k < 4; k++) p.px(x + 7 + Math.floor(grain(i, k, 2) * 14), y + 7 + Math.floor(grain(i, k, 3) * 14), 'slate');
      return;
    }
    if (kind === 'source' || kind === 'sink') { this.port(kind, x, y, live, won); return; }
    // Backing disc the piece turns on.
    p.disc(x + mid, y + mid, 11, 'coal');
    for (const [a, c] of [[0, -11], [11, 0], [0, 11], [-11, 0]]) p.px(x + mid + a, y + mid + c, 'black');
    const q = this.shown[i], whole = Number.isInteger(q);
    const angle = whole ? 0 : -(easeInOut(q - Math.floor(q)) * Math.PI) / 2;
    const arms = kind === 'straight' ? 0b0101 : kind === 'corner' ? 0b0011 : 0b0111;
    const t4 = ((Math.floor(q) % 4) + 4) % 4, bits = ((arms << t4) | (arms >> (4 - t4))) & 15;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const flash = won >= 0 && won < 0.5 && Math.floor(won * 16) % 2 === 0;
    const core: ColorName = live ? (flash ? 'white' : 'frost') : 'haze', rim: ColorName = live ? 'mist' : 'steel';
    // Drawn pixel by pixel so it stays hard-edged at any angle.
    const reach = whole ? mid : mid - 1;
    for (let py = -mid; py < mid; py++) for (let px = -mid; px < mid; px++) {
      const u = px + 0.5, v = py + 0.5;
      const rx = u * cos - v * sin, ry = u * sin + v * cos;
      let d = Math.hypot(rx, ry) - 3.2;
      if (bits & 1 && ry < 0 && ry > -reach) d = Math.min(d, Math.abs(rx) - 3);
      if (bits & 4 && ry > 0 && ry < reach) d = Math.min(d, Math.abs(rx) - 3);
      if (bits & 2 && rx > 0 && rx < reach) d = Math.min(d, Math.abs(ry) - 3);
      if (bits & 8 && rx < 0 && rx > -reach) d = Math.min(d, Math.abs(ry) - 3);
      if (d > 1) continue;
      p.px(x + mid + px, y + mid + py, d > 0 ? 'ink' : d > -1 ? rim : core);
    }
    if (live && whole) this.current(i, x, y, bits);
    // Centre pin.
    p.rect(x + mid - 1, y + mid - 1, 2, 2, live ? 'mist' : 'coal');
  }
  /** Bright beads running outward from the source, along the way the current actually flows. */
  private current(i: number, x: number, y: number, bits: number): void {
    const p = this.p, b = this.board, mid = CELL >> 1, d = this.depth[i];
    const phase = (this.t * 34) % CELL;
    for (const [bit, dx, dy, back] of WAYS) {
      if (!(bits & bit)) continue;
      const nx = (i % b.w) + dx, ny = Math.floor(i / b.w) + dy, j = ny * b.w + nx;
      const joined = nx >= 0 && ny >= 0 && nx < b.w && ny < b.h && this.depth[j] >= 0 && (sides(b, this.turns, j) & back) !== 0;
      if (!joined) continue;
      const inward = this.depth[j] < d;
      // Position along the whole run, so beads pass from tile to tile without a jump.
      const run = inward ? phase : phase - mid;
      const at = inward ? mid - run : run;
      if (at < 0 || at >= mid) continue;
      const bx = x + mid + (dx ? dx * at : 0) - (dx < 0 ? 1 : 0), by = y + mid + (dy ? dy * at : 0) - (dy < 0 ? 1 : 0);
      p.rect(Math.round(bx) - (dx ? 1 : 1), Math.round(by) - (dy ? 1 : 1), dx ? 3 : 2, dy ? 3 : 2, 'white');
    }
  }
  private port(kind: 'source' | 'sink', x: number, y: number, live: boolean, won: number): void {
    const p = this.p, mid = CELL >> 1, src = kind === 'source';
    const on = src || live;
    const c: ColorName = on ? 'frost' : 'haze', r: ColorName = on ? 'mist' : 'steel';
    // stub of track to the open side
    const sx = src ? x + mid : x;
    p.rect(sx, y + mid - 4, mid, 8, 'ink').rect(sx, y + mid - 3, mid, 6, r).rect(sx, y + mid - 2, mid, 4, c);
    p.slab(x + 5, y + 5, 18, 18, 'ink', 2).slab(x + 6, y + 6, 16, 16, on ? 'steel' : 'slate', 2).rect(x + 8, y + 6, 12, 1, on ? 'mist' : 'steel');
    if (src) {
      // A battery terminal: heavy plus.
      p.rect(x + mid - 5, y + mid - 1, 10, 2, 'white').rect(x + mid - 1, y + mid - 5, 2, 10, 'white');
    } else {
      // A lamp that comes on when the current arrives.
      const f = won >= 0 && won < 0.5 && Math.floor(won * 16) % 2 === 0;
      p.disc(x + mid - 1, y + mid - 1, 5, 'ink').disc(x + mid - 1, y + mid - 1, 4, live ? (f ? 'white' : 'frost') : 'coal');
      if (live) p.rect(x + mid - 3, y + mid - 4, 3, 2, 'white'); else p.rect(x + mid - 3, y + mid - 3, 2, 1, 'steel');
    }
  }
}
