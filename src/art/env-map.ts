// Turns a room grid plus its doors into tile kinds the painters understand.
import { TILE, type RoomDef, type ZoneId } from '../core/types';

export type Kind = 'void' | 'top' | 'faceU' | 'faceL' | 'floor' | 'pass';

export class RoomMap {
  readonly w: number;
  readonly h: number;
  readonly kinds: Kind[] = [];
  /** Pixels to the nearest wall, for every pixel; 0 inside walls. Capped at 255. */
  readonly dist: Uint8Array;
  constructor(readonly room: RoomDef) {
    this.h = room.grid.length;
    this.w = Math.max(...room.grid.map((r) => r.length));
    const pass = new Set<number>(), side = new Set<number>();
    for (const o of room.objects) {
      if (o.kind !== 'door' && o.kind !== 'lift' && o.kind !== 'maglock') continue;
      for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) {
        pass.add((o.y + j) * this.w + o.x + i);
        if (o.kind !== 'lift' && o.axis === 'v') side.add((o.y + j) * this.w + o.x + i);
      }
    }
    const opens = (x: number, y: number): boolean => this.walkChar(x, y) || side.has(y * this.w + x);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.char(x, y);
      let k: Kind = 'void';
      if (pass.has(y * this.w + x)) k = 'pass';
      else if (this.walkChar(x, y)) k = 'floor';
      else if (c === '#') {
        const solidBelow = !opens(x, y + 1);
        if (!solidBelow) k = 'faceL';
        else if (this.char(x, y + 1) === '#' && !pass.has((y + 1) * this.w + x) && opens(x, y + 2)) k = 'faceU';
        else k = 'top';
      }
      this.kinds.push(k);
    }
    this.dist = this.field();
  }
  char(x: number, y: number): string { return this.room.grid[y]?.[x] ?? ' '; }
  private walkChar(x: number, y: number): boolean { const c = this.char(x, y); return c !== '#' && c !== ' '; }
  kind(x: number, y: number): Kind { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 'void' : this.kinds[y * this.w + x]; }
  isWalk(x: number, y: number): boolean { const k = this.kind(x, y); return k === 'floor' || k === 'pass'; }
  isFace(x: number, y: number): boolean { const k = this.kind(x, y); return k === 'faceL' || k === 'faceU'; }
  isTop(x: number, y: number): boolean { const k = this.kind(x, y); return k === 'top' || k === 'void'; }
  zoneAt(x: number, y: number): ZoneId | null {
    for (const z of this.room.zones) if (x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h) return z.zone;
    return null;
  }
  private field(): Uint8Array {
    const W = this.w * TILE, H = this.h * TILE, d = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = this.isWalk(x >> 4, y >> 4) ? 255 : 0;
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[y * W + x]) d[y * W + x] = Math.min(255, 1 + Math.min(at(x - 1, y), at(x, y - 1), at(x - 1, y - 1), at(x + 1, y - 1)));
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) if (d[y * W + x]) d[y * W + x] = Math.min(d[y * W + x], 1 + Math.min(at(x + 1, y), at(x, y + 1), at(x + 1, y + 1), at(x - 1, y + 1)));
    return d;
  }
}
