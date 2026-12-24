// Where each pixel of a room gets its light from. Floors use the light that falls on them. A wall face stands
// upright, so it borrows the light of the floor in front of it; the top of a wall only catches a little along its rim.
// Stored as one RGBA pixel per room pixel: R,G = offset to the floor pixel + 128, B = how much arrives, A = kind.
import { TILE, type RoomDef } from '../core/types';
import type { SightGrid } from '../core/sight';

export const KIND = { floor: 255, face: 170, block: 110, top: 0 } as const;
const RIM = 7;

export class SurfaceMap {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
  private readonly cols: number;
  private readonly rows: number;
  private readonly wall: Uint8Array;
  private readonly gate: Uint8Array;
  /** Doorways you walk through sideways: the wall above them is drawn as a face, like above floor. */
  private readonly side: Uint8Array;
  private readonly was: Uint8Array;

  constructor(room: RoomDef) {
    this.rows = room.grid.length; this.cols = room.grid[0].length;
    this.w = this.cols * TILE; this.h = this.rows * TILE;
    this.data = new Uint8Array(this.w * this.h * 4);
    this.wall = new Uint8Array(this.cols * this.rows);
    this.gate = new Uint8Array(this.cols * this.rows);
    this.side = new Uint8Array(this.cols * this.rows);
    this.was = new Uint8Array(this.cols * this.rows).fill(2);
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      const c = room.grid[y][x];
      this.wall[y * this.cols + x] = c === '#' || c === ' ' ? 1 : 0;
    }
    for (const o of room.objects) if (o.kind === 'door' || o.kind === 'lift' || o.kind === 'maglock') {
      for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) {
        if (!this.has(x, y)) continue;
        this.gate[y * this.cols + x] = 1;
        if (o.kind !== 'lift' && o.axis === 'v') this.side[y * this.cols + x] = 1;
      }
    }
  }
  private has(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.cols && y < this.rows; }
  private isWall(x: number, y: number): boolean { return !this.has(x, y) || this.wall[y * this.cols + x] === 1; }

  /** Floor, or a side doorway: whatever makes the wall above it stand as a face. */
  private foot(x: number, y: number): boolean { return this.has(x, y) && (this.wall[y * this.cols + x] === 0 || this.side[y * this.cols + x] === 1); }

  /** Recomputes the tiles affected by doors that moved. Returns the changed pixel rows, or null. */
  refresh(g: SightGrid): { y0: number; y1: number } | null {
    const dirty = new Set<number>();
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      const i = y * this.cols + x, now = g.opaque(x, y) ? 1 : 0;
      if (this.was[i] === now) continue;
      this.was[i] = now;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -3; dx <= 3; dx++) if (this.has(x + dx, y + dy)) dirty.add((y + dy) * this.cols + x + dx);
    }
    if (dirty.size === 0) return null;
    let y0 = this.rows, y1 = 0;
    for (const i of dirty) {
      const y = Math.floor(i / this.cols);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
      this.tile(g, i % this.cols, y);
    }
    return { y0: y0 * TILE, y1: y1 * TILE };
  }

  private put(px: number, py: number, dx: number, dy: number, share: number, kind: number): void {
    const o = (py * this.w + px) * 4, d = this.data;
    d[o] = Math.max(0, Math.min(255, dx + 128)); d[o + 1] = Math.max(0, Math.min(255, dy + 128));
    d[o + 2] = Math.round(Math.max(0, Math.min(1, share)) * 255); d[o + 3] = kind;
  }

  private tile(g: SightGrid, tx: number, ty: number): void {
    const x0 = tx * TILE, y0 = ty * TILE;
    const each = (fn: (px: number, py: number) => void): void => { for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) fn(x0 + x, y0 + y); };
    if (!g.opaque(tx, ty)) { each((px, py) => this.put(px, py, 0, 0, 1, KIND.floor)); return; }
    const wall = this.isWall(tx, ty);

    // Upright surface: a wall face (two tiles above floor) or the front of something tall standing on the floor.
    let base = 0;
    if (wall) base = this.side[ty * this.cols + tx] ? 0 : this.foot(tx, ty + 1) ? ty + 1 : this.foot(tx, ty + 2) ? ty + 2 : 0;
    else { base = ty + 1; while (this.has(tx, base) && !this.isWall(tx, base) && g.opaque(tx, base)) base++; if (this.isWall(tx, base)) base = 0; }
    if (base > 0) {
      // Something tall may stand against the wall; then the light in front of that reaches the face.
      let front = base;
      while (front < base + 3 && g.opaque(tx, front)) front++;
      if (!g.opaque(tx, front)) {
        each((px, py) => {
          const up = base * TILE - 1 - py;
          const sy = front * TILE + 1 + Math.min(14, Math.floor(up * 0.4));
          this.put(px, py, 0, sy - py, 1 - 0.006 * Math.min(32, up), wall ? KIND.face : KIND.block);
        });
        return;
      }
    }
    // Seen from behind or from above: light only catches the edge nearest to open floor.
    const deep = !wall || base > 0 || this.gate[ty * this.cols + tx] === 1;
    const reach = deep ? TILE * 4 : RIM, near = deep ? 3 : 1;
    const open: number[] = [];
    for (let ny = ty - near; ny <= ty + near; ny++) for (let nx = tx - near; nx <= tx + near; nx++) if (!g.opaque(nx, ny)) open.push(nx * TILE, ny * TILE);
    each((px, py) => {
      let best = Infinity, bx = 0, by = 0;
      for (let i = 0; i < open.length; i += 2) {
        const qx = Math.max(open[i] + 1, Math.min(open[i] + TILE - 2, px)), qy = Math.max(open[i + 1] + 1, Math.min(open[i + 1] + TILE - 2, py));
        const d = Math.hypot(qx - px, qy - py);
        if (d < best) { best = d; bx = qx; by = qy; }
      }
      if (best > reach) { this.put(px, py, 0, 0, 0, deep ? KIND.block : KIND.top); return; }
      this.put(px, py, bx - px, by - py, deep ? 0.95 - best / 40 : 1 - (best - 1) / RIM, deep ? KIND.block : KIND.top);
    });
  }
}
