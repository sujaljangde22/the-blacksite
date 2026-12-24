import { DECOR, TILE, type RoomDef, type RoomObject, type ZoneId } from './types';
import { footprint, isFixed, isGate, isTall, type Rect } from './solid';
import type { SightGrid } from './sight';

export const isFloor = (c: string): boolean => c !== '#' && c !== ' ';

/** Live tile map of one room: what blocks walking and what blocks sight, updated as doors move. */
export class RoomGrid implements SightGrid {
  readonly w: number;
  readonly h: number;
  /** Goes up whenever something that blocks sight changes. */
  version = 0;
  private readonly walk: Uint8Array;
  private readonly see: Uint8Array;
  private readonly zoneOf: (ZoneId | null)[];
  private readonly rows: string[];

  constructor(room: RoomDef) {
    this.rows = room.grid;
    this.w = room.grid[0].length;
    this.h = room.grid.length;
    const n = this.w * this.h;
    this.walk = new Uint8Array(n);
    this.see = new Uint8Array(n);
    this.zoneOf = new Array<ZoneId | null>(n).fill(null);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x;
      if (!isFloor(room.grid[y][x])) { this.walk[i] = 1; this.see[i] = 1; }
      this.zoneOf[i] = room.zones.find((z) => x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h)?.zone ?? null;
    }
    for (const p of room.decor) {
      const def = DECOR[p.key];
      if (def.solid) this.fill({ x: p.x, y: p.y, w: def.w, h: def.h }, true, def.opaque);
    }
    for (const o of room.objects) if (isFixed(o) || isGate(o)) this.block(o, true);
  }
  private fill(r: Rect, walk: boolean | null, see: boolean | null): void {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
      if (walk !== null) this.walk[y * this.w + x] = walk ? 1 : 0;
      if (see !== null) this.see[y * this.w + x] = see ? 1 : 0;
    }
  }
  /** Close (true) or open (false) an object's footprint. */
  block(o: RoomObject, closed: boolean): void {
    const tall = isTall(o);
    this.fill(footprint(o), closed, tall ? closed : null);
    if (tall) this.version++;
  }
  inside(tx: number, ty: number): boolean { return tx >= 0 && ty >= 0 && tx < this.w && ty < this.h; }
  solid(tx: number, ty: number): boolean { return !this.inside(tx, ty) || this.walk[ty * this.w + tx] === 1; }
  opaque(tx: number, ty: number): boolean { return !this.inside(tx, ty) || this.see[ty * this.w + tx] === 1; }
  floorAt(px: number, py: number): string { return this.rows[Math.floor(py / TILE)]?.[Math.floor(px / TILE)] ?? ' '; }
  zoneAt(px: number, py: number): ZoneId | null { return this.zoneTile(Math.floor(px / TILE), Math.floor(py / TILE)); }
  zoneTile(tx: number, ty: number): ZoneId | null { return this.inside(tx, ty) ? this.zoneOf[ty * this.w + tx] : null; }
  /** Does a box centred on px,py touch a solid tile? */
  boxHits(px: number, py: number, halfW: number, halfH: number): boolean {
    const x0 = Math.floor((px - halfW) / TILE), x1 = Math.floor((px + halfW - 0.001) / TILE);
    const y0 = Math.floor((py - halfH) / TILE), y1 = Math.floor((py + halfH - 0.001) / TILE);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.solid(x, y)) return true;
    return false;
  }
  /** Same grid, but seeing through the block of opaque decor that covers this tile. For lights inside a housing. */
  without(rects: Rect[]): SightGrid {
    const self = this;
    return {
      w: this.w, h: this.h,
      opaque: (x, y) => self.opaque(x, y) && !rects.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h),
    };
  }
}
