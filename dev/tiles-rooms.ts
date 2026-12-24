import type { RoomDef, RoomId, ZoneId } from '../src/core/types';

const FLOORS: Record<RoomId, [string, string, string]> = { lab: ['_', '.', ','], storage: ['.', ',', '~'], security: ['.', '_', ':'], reactor: ['.', ':', ','], lift: [',', '.', ':'] };
const ZONE: Record<RoomId, ZoneId> = { lab: 'ward', storage: 'bay', security: 'check', reactor: 'pump', lift: 'lobby' };

/** One screen of architecture with every wall case: alcove, pillar, step, side door, thick and thin walls. */
export function sampleRoom(id: RoomId): RoomDef {
  const [a, b, c] = FLOORS[id];
  const grid = [
    '##############################  ',
    '##############################  ',
    '##############################  ',
    '#AAAAAAAAAAAAA###AAAAAAAAAAAA#  ',
    '#AAAAAAAAAAAAA###AAAAAAAAAAAA#  ',
    '#AAAAAAAAAAAAA###AAAAAAAAAAAA#  ',
    '#AAAAAAAAAAAAA###BBBBBBBBBBBB#  ',
    '#AAAAAAAAAAAAAAAABBBBBBBBBBBB#  ',
    '#AAAAAAAAAAAAAAAABBBBBBBBBBBB#  ',
    '#AAAAAAAAAAAAA###BBBB###BBBBB#  ',
    '####AA###########BBBB###BBBBB#  ',
    '####AA###########BBBB###BBBBB#  ',
    '####AA###########BBBBBBBBBBBB#  ',
    '#CCCCCCCCCCCCC###BBBBBBBBBBBB#  ',
    '#CCCCCCCCCCCCC################  ',
    '#CCCCCCCCCCCCC################  ',
    '##############################  ',
    '##############################  ',
  ].map((r) => r.replaceAll('A', a).replaceAll('B', b).replaceAll('C', c));
  return { id, name: id, grid, zones: [{ zone: ZONE[id], x: 0, y: 0, w: 32, h: 18 }], spawns: {}, objects: [], decor: [], drones: [], cameras: [], lights: [] };
}

/** One big plain floor to lay sprites out on. */
export function emptyRoom(id: RoomId, w = 30, h = 60): RoomDef {
  const f = FLOORS[id][1], grid = Array.from({ length: h }, (_, y) => (y < 3 || y === h - 1 ? '#'.repeat(w) : `#${f.repeat(w - 2)}#`));
  return { id, name: id, grid, zones: [{ zone: ZONE[id], x: 0, y: 0, w, h }], spawns: {}, objects: [], decor: [], drones: [], cameras: [], lights: [] };
}
