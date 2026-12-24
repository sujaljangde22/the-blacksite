// Draws one room: floors, walls, decor and every object in it.
import type Phaser from 'phaser';
import { DEPTH, type RoomFrame, type RoomViewApi } from '../contracts';
import { DECOR, TILE, type DecorPlace, type RoomDef, type ZoneId } from '../core/types';
import { DECOR_SPRITES, JOINED, type DecorSprite } from '../art/decor';
import { Px, hash } from '../art/env-px';
import type { RoomMap } from '../art/env-map';
import { castShadow, shadowOf } from '../art/env-shadow';
import { ENV, bakeEnvironment, paintRoom } from '../art/tiles';

interface LiveDecor { img: Phaser.GameObjects.Image; sprite: DecorSprite; zone: ZoneId | null; offset: number }

export class RoomView implements RoomViewApi {
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private readonly textures: string[] = [];
  private readonly live: LiveDecor[] = [];
  private readonly map: RoomMap;

  constructor(private readonly scene: Phaser.Scene, private readonly room: RoomDef) {
    bakeEnvironment(scene);
    const art = paintRoom(room);
    this.map = art.map;
    const shadow = new Px(art.floor.w, art.floor.h);
    for (const d of room.decor) this.placeDecor(d, shadow);
    this.layer('floor', art.floor, DEPTH.floor);
    this.layer('face', art.face, DEPTH.wallFace);
    this.layer('shadow', shadow, DEPTH.contactShadow);
    this.layer('top', art.top, DEPTH.wallTop);
  }

  private layer(name: string, px: Px, depth: number): void {
    const key = `room-${this.room.id}-${name}`;
    px.toTexture(this.scene, key);
    this.textures.push(key);
    this.parts.push(this.scene.add.image(0, 0, key).setOrigin(0).setDepth(depth));
  }

  private placeDecor(d: DecorPlace, shadow: Px): void {
    const def = DECOR[d.key], all = DECOR_SPRITES[d.key];
    if (!all?.length) return;
    const own = all.filter((s) => s.only === this.room.id), list = own.length ? own : all.filter((s) => !s.only);
    const i = JOINED.has(d.key) ? this.joins(d) : Math.floor(hash(d.x, d.y, d.key.length * 7 + 3) * list.length);
    const s = list[i] ?? list[0], X = d.x * TILE, Y = d.y * TILE, base = Y + def.h * TILE;
    const depth = def.layer === 'floor' ? DEPTH.floorDecor : def.layer === 'wall' ? DEPTH.wallDecor : def.layer === 'over' ? DEPTH.over : DEPTH.stand + base;
    const dx = d.flip ? def.w * TILE - s.dx - s.w : s.dx;
    const img = this.scene.add.image(X + dx, Y + s.dy, ENV, s.still).setOrigin(0).setDepth(depth).setFlipX(!!d.flip);
    this.parts.push(img);
    if (def.layer === 'stand') castShadow(shadow, X, Y, def.w * TILE, def.h * TILE, shadowOf(d.key));
    if (s.live.length) this.live.push({ img, sprite: s, zone: this.zoneOf(d.x, d.y, def.w, def.h), offset: hash(d.x, d.y, 9) * 7 });
  }
  /** Which sides touch another piece of the same kind: N1 E2 S4 W8. */
  private joins(d: DecorPlace): number {
    const at = (x: number, y: number): boolean => this.room.decor.some((o) => o.key === d.key && o.x === x && o.y === y);
    return +at(d.x, d.y - 1) | (+at(d.x + 1, d.y) << 1) | (+at(d.x, d.y + 1) << 2) | (+at(d.x - 1, d.y) << 3);
  }
  /** Wall pieces belong to the zone of the floor below them. */
  private zoneOf(x: number, y: number, w: number, h: number): ZoneId | null {
    const cx = x + (w >> 1);
    for (let j = 0; j < 4; j++) if (this.map.isWalk(cx, y + h - 1 + j)) return this.map.zoneAt(cx, y + h - 1 + j);
    return this.map.zoneAt(cx, y);
  }

  update(f: RoomFrame): void {
    for (const l of this.live) {
      const on = l.zone ? f.zones[l.zone] : false;
      const name = on ? l.sprite.live[Math.floor(f.time * l.sprite.fps + l.offset) % l.sprite.live.length] : l.sprite.still;
      if (l.img.frame.name !== name) l.img.setFrame(name);
    }
  }
  destroy(): void {
    for (const p of this.parts) p.destroy();
    for (const t of this.textures) this.scene.textures.remove(t);
  }
}
