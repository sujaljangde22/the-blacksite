// Entry point for environment art: one shared sprite sheet, plus the large pictures baked per room.
import type Phaser from 'phaser';
import type { RoomDef } from '../core/types';
import { Atlas, type Px } from './env-px';
import { paintFloors } from './env-floors';
import { RoomMap } from './env-map';
import { paintWalls } from './env-walls';
import { addDecor } from './decor';
import { addObjects } from './objects';

/** Texture holding every decor and object sprite, one frame each. */
export const ENV = 'env';

/** Draws all shared environment textures. Safe to call twice. */
export function bakeEnvironment(scene: Phaser.Scene): void {
  if (scene.textures.exists(ENV)) return;
  const atlas = new Atlas();
  addDecor(atlas);
  addObjects(atlas);
  atlas.bake(scene, ENV);
}

export interface RoomArt { map: RoomMap; floor: Px; face: Px; top: Px }
export function paintRoom(room: RoomDef): RoomArt {
  const map = new RoomMap(room);
  return { map, floor: paintFloors(map), ...paintWalls(map) };
}

/** The same room with every secret door closed over, as one picture. */
export function paintUncut(room: RoomDef): Px {
  const map = new RoomMap({ ...room, objects: room.objects.filter((o) => o.kind !== 'maglock') }), { face, top } = paintWalls(map);
  return paintFloors(map).blit(face, 0, 0).blit(top, 0, 0);
}
