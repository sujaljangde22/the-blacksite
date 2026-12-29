// Draws one room: floors, walls, decor and every object in it.
import type Phaser from 'phaser';
import { DEPTH, type RoomFrame, type RoomViewApi } from '../contracts';
import { DECOR, TILE, type DecorPlace, type RoomDef, type ZoneId } from '../core/types';
import { DECOR_SPRITES, JOINED, type DecorSprite } from '../art/decor';
import { Px, hash } from '../art/env-px';
import type { RoomMap } from '../art/env-map';
import { castShadow, shadowOf } from '../art/env-shadow';
import { makeObject, type ObjView, type Stage } from '../art/env-objviews';
import { ENV, bakeEnvironment, paintRoom, paintUncut } from '../art/tiles';

interface LiveDecor { img: Phaser.GameObjects.Image; sprite: DecorSprite; zone: ZoneId | null; offset: number }

export class RoomView implements RoomViewApi {
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private readonly textures: string[] = [];
  private readonly live: LiveDecor[] = [];
  private readonly map: RoomMap;
  private readonly objects: { id: string; view: ObjView }[] = [];
  /** The switch that restarts the reactor, if it is in this room. */
  private readonly starter: string | null;
  /** Four corner marks around whatever E would act on. */
  private readonly corners: Phaser.GameObjects.Image[];

  constructor(private readonly scene: Phaser.Scene, private readonly room: RoomDef) {
    bakeEnvironment(scene);
    const art = paintRoom(room);
    this.map = art.map;
    const shadow = new Px(art.floor.w, art.floor.h);
    for (const d of room.decor) this.placeDecor(d, shadow);
    this.starter = room.objects.find((o) => o.kind === 'switch' && o.action === 'reactor')?.id ?? null;
    const stage: Stage = {
      room, map: this.map, floor: art.floor, face: art.face, shadow,
      uncut: () => paintUncut(room),
      add: (frame, x, y, depth) => this.keep(scene.add.image(x, y, ENV, frame).setOrigin(0).setDepth(depth)),
      own: (name, frames, x, y, depth) => this.own(name, frames, x, y, depth),
    };
    for (const o of room.objects) { const view = makeObject(stage, o); if (view) this.objects.push({ id: o.id, view }); }
    this.corners = [0, 1, 2, 3].map((i) => this.keep(scene.add.image(0, 0, ENV, 'focus').setOrigin(0).setDepth(DEPTH.fx).setFlip((i & 1) === 1, i > 1).setVisible(false)));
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

  private keep<T extends Phaser.GameObjects.GameObject>(g: T): T { this.parts.push(g); return g; }
  /** Pictures that only this room needs, side by side in one texture. */
  private own(name: string, frames: Px[], x: number, y: number, depth: number): Phaser.GameObjects.Image {
    const { w, h } = frames[0], key = `room-${this.room.id}-obj-${name}`, sheet = new Px(w * frames.length, h);
    frames.forEach((f, i) => sheet.blit(f, i * w, 0));
    sheet.toTexture(this.scene, key);
    frames.forEach((_, i) => this.scene.textures.get(key).add(String(i), 0, i * w, 0, w, h));
    this.textures.push(key);
    return this.keep(this.scene.add.image(x, y, key, '0').setOrigin(0).setDepth(depth));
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

  /** Anything tall that the player walks behind turns thin, so they never lose sight of themselves. */
  reveal(p: { x: number; y: number } | null, dt: number): void {
    this.tall ??= this.parts.filter((o): o is Phaser.GameObjects.Image => o.type === 'Image' && 'frame' in o)
      .filter((o) => ((o.depth > DEPTH.stand && o.depth < DEPTH.wallTop) ) && o.displayHeight > 18 || o.depth === DEPTH.over);
    for (const o of this.tall) {
      const covers = p !== null && o.depth > DEPTH.stand + p.y && o.x < p.x + 5 && o.x + o.displayWidth > p.x - 5 && o.y < p.y - 5 && o.y + o.displayHeight > p.y - 16;
      const want = covers ? 0.4 : 1;
      if (o.alpha !== want) o.setAlpha(Math.abs(want - o.alpha) < 0.05 || dt === 0 ? want : o.alpha + (want - o.alpha) * Math.min(1, dt * 10));
    }
  }
  private tall: Phaser.GameObjects.Image[] | null = null;

  update(f: RoomFrame): void {
    const restarted = this.starter !== null && f.obj(this.starter).used;
    for (const l of this.live) {
      const on = l.zone ? f.zones[l.zone] : false, frames = restarted && l.sprite.hot.length ? l.sprite.hot : l.sprite.live;
      const name = on || frames === l.sprite.hot ? frames[Math.floor(f.time * l.sprite.fps + l.offset) % frames.length] : l.sprite.still;
      if (l.img.frame.name !== name) l.img.setFrame(name);
    }
    let focus: ObjView | null = null;
    for (const { id, view } of this.objects) {
      const s = f.obj(id);
      view.update(s, f);
      if (s.focus) focus = view;
    }
    const b = focus?.box, out = Math.floor(f.time * 2.5) % 2;
    this.corners.forEach((c, i) => {
      c.setVisible(!!b);
      if (b) c.setPosition(i & 1 ? b.x + b.w - 2 + out : b.x - 3 - out, i > 1 ? b.y + b.h - 2 + out : b.y - 3 - out);
    });
  }
  destroy(): void {
    for (const p of this.parts) p.destroy();
    for (const t of this.textures) this.scene.textures.remove(t);
  }
}
