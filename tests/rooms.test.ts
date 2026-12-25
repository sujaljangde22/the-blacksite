import { describe, expect, it } from 'vitest';
import { checkContract, checkLinks, checkRoom } from '../src/content/check';
import type { RoomDef, RoomId } from '../src/core/types';

/** Whatever rooms exist so far. */
export const files = import.meta.glob<Record<string, RoomDef>>('../src/content/rooms/{lab,storage,security,reactor,lift}.ts', { eager: true });
export const rooms = Object.fromEntries(Object.entries(files).map(([path, m]) => { const id = path.match(/(\w+)\.ts$/)![1]; return [id, m[id]]; })) as Partial<Record<RoomId, RoomDef>>;

describe.each(Object.values(rooms).map((r) => [r.id, r] as const))('%s', (id, room) => {
  it('has no layout mistakes', () => expect(checkRoom(room)).toEqual([]));
  it('has every id the rest of the game refers to', () => expect(checkContract(room)).toEqual([]));
  it('is filed under its own id', () => expect(rooms[id]).toBe(room));
});
it('links rooms to places that exist', () => expect(checkLinks(rooms)).toEqual([]));

describe('the checker itself', () => {
  const room = (over: Partial<RoomDef> = {}): RoomDef => ({
    id: 'lab', name: 'Test',
    grid: [
      '##################',
      '##################',
      '##################',
      '##..............##',
      '##..............##',
      '##..............##',
      '##..............##',
      '##..............##',
      '##################',
      '##################',
      '##################',
      '##..............##',
      '##..............##',
      '##..............##',
      '##################',
    ],
    zones: [{ zone: 'ward', x: 2, y: 3, w: 14, h: 11 }],
    spawns: { start: { x: 3, y: 3, dir: 's' } },
    objects: [{ id: 'gap', kind: 'door', axis: 'h', x: 8, y: 8, w: 2, h: 3, zone: null }],
    decor: [], drones: [], cameras: [],
    lights: [{ x: 4, y: 5, r: 4, zone: 'ward', tint: 'cold' }, { x: 12, y: 5, r: 4, zone: 'ward', tint: 'cold' }, { x: 9, y: 12, r: 6, zone: 'ward', tint: 'cold' }],
    ...over,
  });
  const base = room();
  const having = (o: RoomDef['objects'][number]) => room({ objects: [...base.objects, o] });
  const redraw = (y: number, row: string) => room({ grid: base.grid.map((r, i) => (i === y ? row : r)) });
  const drone = (route: [number, number][], more = {}) => room({ drones: [{ id: 'd', type: 'orderly', zone: 'ward', route, ...more }] });

  it('passes a sound room', () => expect(checkRoom(base)).toEqual([]));
  it.each<[string, RoomDef, RegExp]>([
    ['uneven rows', redraw(4, '##..............#'), /Row 4 is 17/],
    ['an unknown tile', redraw(4, '##....x.........##'), /Unknown tile "x" at 6,4/],
    ['an open border', redraw(4, '...............###'), /border is open at 0,4/],
    ['a thin wall', redraw(8, '##..............##'), /2 thick/],
    ['a repeated id', having({ id: 'gap', kind: 'bin', x: 3, y: 6 }), /"gap" is used twice/],
    ['a door that is not in a wall', having({ id: 'bad', kind: 'door', axis: 'h', x: 5, y: 7, w: 2, h: 3, zone: null }), /bad at 5,7 must be entirely inside wall/],
    ['a door of the wrong shape', having({ id: 'bad', kind: 'door', axis: 'h', x: 12, y: 8, w: 3, h: 3, zone: null }), /bad must be 2 tiles wide/],
    ['a panel inside a wall', having({ id: 'bad', kind: 'panel', x: 5, y: 2, group: 'lab' }), /bad at 5,2 must be on floor/],
    ['a duct with no floor in front', having({ id: 'bad', kind: 'duct', x: 5, y: 9, face: 's', fanZone: null, to: { room: 'lab', duct: 'bad' } }), /bad at 5,9 needs clear floor in front/],
    ['a room door with no exit', having({ id: 'bad', kind: 'door', axis: 'h', x: 12, y: 8, w: 2, h: 3, zone: null, crossRoom: true }), /has no exit behind it/],
    ['a laser that leaves a gap', having({ id: 'bad', kind: 'laser', axis: 'v', x: 9, y: 3, w: 1, h: 4, zone: 'ward' }), /walk around it/],
    ['furniture in a doorway', room({ decor: [{ key: 'desk', x: 8, y: 7 }] }), /desk at 8,7 blocks the doorway of gap/],
    ['furniture on a spawn', room({ decor: [{ key: 'crate', x: 3, y: 3 }] }), /blocks spawn start/],
    ['furniture on furniture', room({ decor: [{ key: 'desk', x: 5, y: 5 }, { key: 'crate', x: 6, y: 5 }] }), /crate at 6,5 overlaps desk at 5,5/],
    ['wall decor off the wall face', room({ decor: [{ key: 'poster', x: 5, y: 0 }] }), /not entirely on a wall face/],
    ['a camera off the wall face', room({ cameras: [{ id: 'c', x: 5, y: 5, zone: 'ward', angle: 90, sweep: 60, period: 6 }] }), /c at 5,5 is not on a wall face/],
    ['a lane one tile wide', room({ decor: [{ key: 'shelf', x: 2, y: 6 }, { key: 'shelf', x: 6, y: 6 }, { key: 'shelf', x: 11, y: 6 }, { key: 'crate', x: 15, y: 6 }] }), /lanes 2 tiles wide/],
    ['a route through a wall', drone([[12, 5], [12, 12]]), /d hits something/],
    ['a route through furniture', room({ decor: [{ key: 'crate', x: 12, y: 5 }], drones: [{ id: 'd', type: 'orderly', zone: 'ward', route: [[10, 5], [15, 5]] }] }), /d hits something/],
    ['a patrol beside a spawn', drone([[6, 4], [14, 4]]), /in view of spawn start/],
    ['a zone with too few lights', room({ lights: base.lights.slice(0, 2) }), /ward zone has 2 lights/],
    ['a zone with no shadow', room({ lights: [...base.lights, { x: 9, y: 5, r: 16, zone: 'ward', tint: 'cold' }, { x: 8, y: 12, r: 16, zone: 'ward', tint: 'cold' }] }), /in shadow when it is on/],
    ['a zone with little light', room({ lights: base.lights.map((l) => ({ ...l, r: 1.5 })) }), /lit when it is on/],
  ])('reports %s', (_, bad, message) => {
    expect(checkRoom(bad).join('\n')).toMatch(message);
  });
  it('allows a patrol beside a spawn when it only exists in the escape', () => {
    expect(checkRoom(drone([[6, 4], [14, 4]], { escapeOnly: true }))).toEqual([]);
  });
  it('reports an object nobody can stand beside', () => {
    const bad = room({ objects: [...base.objects, { id: 'bad', kind: 'bin', x: 2, y: 7 }], decor: [{ key: 'crate', x: 2, y: 6 }, { key: 'crate', x: 3, y: 7 }] });
    expect(checkRoom(bad)).toContain('bad has no free floor tile beside it to stand on.');
  });
  it('reports missing ids and wrong settings', () => {
    const lab = rooms.lab!;
    expect(checkContract({ ...lab, objects: lab.objects.filter((o) => o.id !== 'card1') })).toEqual(['Missing pickup card1.']);
    expect(checkContract({ ...lab, objects: lab.objects.map((o) => (o.id === 'lab-office' && o.kind === 'door' ? { ...o, zone: 'ward' as const } : o)) })).toEqual(['lab-office has zone ward, it should be test.']);
  });
});
