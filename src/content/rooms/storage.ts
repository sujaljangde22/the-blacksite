import type { RoomDef } from '../../core/types';

/**
 * Storage: noise and distraction.
 * West: receiving vestibule with the panel. South: the Loading Bay, three lanes between tall shelving.
 * East: the reactor gate and, below it, the crane gantry. North: the Cold Store behind the container.
 * North-west, behind the returns shelf: the night office, open only when both zones are dark.
 */
export const storage: RoomDef = {
  id: 'storage',
  name: 'Storage',
  grid: [
    '############################################################', // 00
    '############################################################', // 01
    '########################################..##################', // 02
    '########################################..##################', // 03
    '############################################################', // 04
    '############################################################', // 05
    '######################......################################', // 06
    '#########...........##......##~~~~~~~~~~~~~#################', // 07
    '#########...........##......##~~~~~~~~~~~~~#######..########', // 08
    '#########...........##~~~~~~~~~~~~~~~~~~~~~#######..########', // 09
    '#########...........##~~~~~~~~~~~~~~~~~~~~~#################', // 10
    '#########...........##~~~~~~~~~~~~~~~~~~~~~#################', // 11
    '#########...........##~~~~~~~~~~~~~~~~~~~~~#################', // 12
    '######################~~~~~~~~~~~~~~~~~~~~~##............###', // 13
    '######################~~~~~~~~~~~~~~~~~~~~~##............###', // 14
    '#############################################............###', // 15
    '#############,,,,,,,,########################............###', // 16
    '#############,,,,,,,,########################............###', // 17
    '#############,,,,,,,,#########....##.......##............###', // 18
    '#############,,,,,,,,#########....##.......##............###', // 19
    '#############,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,###', // 20
    '#############,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,###', // 21
    '#####,,,,,,##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,###', // 22
    '#####,,,,,,##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,###', // 23
    '#,,##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,###', // 24
    '#,,##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,###', // 25
    '#####,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,###', // 26
    '#####,,,,,,##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,:::::::::::###', // 27
    '#############,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,:::::::::::###', // 28
    '#############,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,:::::::::::###', // 29
    '#############,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,:::::::::::###', // 30
    '###############......###......##############################', // 31
    '###############......###......##############################', // 32
    '############################################################', // 33
  ],
  zones: [
    { zone: 'cold', x: 22, y: 1, w: 22, h: 14 },
    { zone: 'bay', x: 13, y: 16, w: 17, h: 17 },
    { zone: 'bay', x: 30, y: 13, w: 27, h: 20 },
  ],
  spawns: {
    'from-lab': { x: 6, y: 25, dir: 'e' },
    'from-security': { x: 40, y: 8, dir: 's' },
    'from-reactor': { x: 50, y: 15, dir: 's' },
  },
  objects: [
    // Receiving vestibule
    { kind: 'exit', id: 'exit-lab', x: 1, y: 24, w: 2, h: 2, to: 'lab', spawn: 'from-storage' },
    { kind: 'door', id: 'storage-lab', x: 3, y: 24, w: 2, h: 2, axis: 'v', zone: 'ward', card: 'card1', crossRoom: true },
    { kind: 'panel', id: 'panel-storage', x: 7, y: 22, group: 'storage' },
    { kind: 'pickup', id: 'bolts-1', x: 9, y: 26, item: 'bolts' },

    // Loading Bay
    { kind: 'bin', id: 'bin-bay-west', x: 20, y: 32 },
    { kind: 'machine', id: 'conveyor-bay', x: 24, y: 32, w: 4, h: 1, zone: 'bay', style: 'conveyor' },
    { kind: 'hide', id: 'locker-dock', x: 15, y: 32, style: 'locker' },
    { kind: 'hide', id: 'locker-bay-mid', x: 28, y: 20, style: 'locker' },
    { kind: 'log', id: 'log04', x: 40, y: 18, log: 'log04' },
    { kind: 'debris', id: 'scrap-returns', x: 15, y: 18, w: 2, h: 2, style: 'scrap' },
    { kind: 'debris', id: 'scrap-bay', x: 36, y: 25, w: 3, h: 1, style: 'scrap' },
    { kind: 'container', id: 'container', x: 30, y: 19, w: 4, h: 2 },

    // Crane gantry
    { kind: 'switch', id: 'crane', x: 56, y: 27, action: 'crane', zone: 'bay' },
    { kind: 'pickup', id: 'wedge', x: 51, y: 29, item: 'wedge' },
    { kind: 'hide', id: 'locker-gantry', x: 56, y: 30, style: 'locker' },
    { kind: 'bin', id: 'bin-gantry', x: 46, y: 30 },

    // Reactor gate
    { kind: 'door', id: 'storage-reactor', x: 50, y: 10, w: 2, h: 3, axis: 'h', zone: 'bay', card: 'card2', crossRoom: true },
    { kind: 'exit', id: 'exit-reactor', x: 50, y: 8, w: 2, h: 2, to: 'reactor', spawn: 'from-storage' },
    { kind: 'hide', id: 'locker-gate', x: 47, y: 13, style: 'locker' },

    // Cold Store
    { kind: 'door', id: 'storage-cold', x: 31, y: 15, w: 2, h: 3, axis: 'h', zone: 'cold' },
    { kind: 'log', id: 'log03', x: 24, y: 7, log: 'log03' },
    { kind: 'hide', id: 'locker-office', x: 27, y: 6, style: 'locker' },
    { kind: 'hide', id: 'locker-cold', x: 35, y: 7, style: 'locker' },
    { kind: 'duct', id: 'duct-cold', x: 37, y: 6, to: { room: 'security', duct: 'duct-check' }, fanZone: 'cold', face: 's' },
    { kind: 'machine', id: 'compressor-cold', x: 42, y: 13, w: 1, h: 1, zone: 'cold', style: 'steam' },
    { kind: 'debris', id: 'ice-lane', x: 34, y: 13, w: 2, h: 2, style: 'ice' },
    { kind: 'debris', id: 'ice-stair', x: 37, y: 7, w: 2, h: 2, style: 'ice' },
    { kind: 'door', id: 'storage-security', x: 40, y: 4, w: 2, h: 3, axis: 'h', zone: 'cold', code: 'log03', keypadSide: 's', crossRoom: true },
    { kind: 'exit', id: 'exit-security', x: 40, y: 2, w: 2, h: 2, to: 'security', spawn: 'from-storage' },

    // Night office
    { kind: 'maglock', id: 'night-mag', x: 17, y: 13, w: 2, h: 3, axis: 'h', zones: ['bay', 'cold'], insideDir: 'n' },
    { kind: 'pickup', id: 'fuse', x: 12, y: 8, item: 'fuse' },
    { kind: 'log', id: 'log09', x: 10, y: 9, log: 'log09' },
  ],
  decor: [
    // Receiving vestibule
    { key: 'wallSign', x: 8, y: 20 }, { key: 'clock', x: 5, y: 21 }, { key: 'wallGauge', x: 10, y: 21 },
    { key: 'crate', x: 5, y: 27 }, { key: 'barrel', x: 10, y: 27 }, { key: 'floorArrow', x: 10, y: 25 },
    { key: 'papers', x: 8, y: 24 }, { key: 'stain', x: 6, y: 26 },

    // Shelving, two staggered rows
    { key: 'shelf', x: 13, y: 23 }, { key: 'shelf', x: 17, y: 23 }, { key: 'shelf', x: 25, y: 23 },
    { key: 'shelf', x: 35, y: 23 }, { key: 'shelf', x: 39, y: 23 },
    { key: 'shelf', x: 13, y: 27 }, { key: 'shelf', x: 20, y: 27 }, { key: 'shelf', x: 24, y: 27 },
    { key: 'shelf', x: 33, y: 27 }, { key: 'shelf', x: 37, y: 27 },
    // Returns alcove: the shelf hides the maglock from the lane
    { key: 'shelf', x: 17, y: 19 }, { key: 'crateStack', x: 13, y: 16 }, { key: 'fallenLight', x: 15, y: 17 },
    { key: 'crate', x: 20, y: 16 }, { key: 'wallSign', x: 14, y: 14 }, { key: 'cables', x: 18, y: 17 },
    // North wall of the bay
    { key: 'wallSign', x: 23, y: 18 }, { key: 'poster', x: 26, y: 19 }, { key: 'wallSign', x: 28, y: 18 },
    // Electrical alcove
    { key: 'wallCable', x: 36, y: 16 }, { key: 'fuseBox', x: 38, y: 17 }, { key: 'fuseBox', x: 39, y: 17 }, { key: 'fuseBox', x: 40, y: 17 }, { key: 'wallCable', x: 41, y: 16 },
    { key: 'cables', x: 38, y: 18 }, { key: 'papers', x: 41, y: 19 }, { key: 'barrel', x: 36, y: 18 }, { key: 'crate', x: 42, y: 18 },
    // Cold dock
    { key: 'floorStripe', x: 29, y: 21 }, { key: 'floorStripe', x: 31, y: 21 }, { key: 'floorStripe', x: 33, y: 21 },
    { key: 'floorArrow', x: 31, y: 22 }, { key: 'floorArrow', x: 32, y: 22 },
    // Truck docks
    { key: 'floorStripe', x: 16, y: 31 }, { key: 'floorStripe', x: 18, y: 31 }, { key: 'floorStripe', x: 24, y: 30 }, { key: 'floorStripe', x: 26, y: 30 },
    { key: 'barrel', x: 13, y: 30 }, { key: 'barrel', x: 14, y: 30 }, { key: 'crate', x: 22, y: 30 }, { key: 'crate', x: 23, y: 30 },
    { key: 'crate', x: 36, y: 30 }, { key: 'crate', x: 37, y: 30 }, { key: 'barrel', x: 38, y: 30 }, { key: 'puddle', x: 33, y: 29 }, { key: 'barrel', x: 43, y: 30 }, { key: 'barrel', x: 44, y: 30 },
    { key: 'drain', x: 21, y: 25 }, { key: 'drain', x: 38, y: 21 }, { key: 'stain', x: 27, y: 25 },
    // Yard
    { key: 'crateStack', x: 47, y: 22 }, { key: 'forklift', x: 49, y: 22 }, { key: 'pallet', x: 55, y: 21 }, { key: 'crate', x: 56, y: 23 },
    { key: 'stain', x: 52, y: 24 }, { key: 'floorStripe', x: 45, y: 20 }, { key: 'floorStripe', x: 54, y: 20 },
    // Gantry rails: open to the north at 53-54 and to the west at 28-29
    ...[45, 46, 47, 48, 49, 50, 51, 52, 55, 56].map((x) => ({ key: 'railing' as const, x, y: 26 })),
    { key: 'railing', x: 45, y: 27 }, { key: 'railing', x: 45, y: 30 },
    // Overhead
    ...[29, 33, 37, 41, 45, 49].map((x) => ({ key: 'craneRail' as const, x, y: 24 })),
    { key: 'chain', x: 30, y: 22 }, { key: 'chain', x: 33, y: 22 }, { key: 'chain', x: 44, y: 24 }, { key: 'chain', x: 51, y: 24 },
    { key: 'chain', x: 23, y: 20 }, { key: 'chain', x: 17, y: 28 }, { key: 'chain', x: 47, y: 16 },
    // Reactor gate
    { key: 'wallPipes', x: 45, y: 11 }, { key: 'wallSign', x: 48, y: 11 }, { key: 'wallSign', x: 52, y: 11 }, { key: 'wallPipes', x: 54, y: 11 },
    { key: 'wallGauge', x: 49, y: 12 }, { key: 'wallGauge', x: 52, y: 12 },
    { key: 'coolantTank', x: 45, y: 13 }, { key: 'coolantTank', x: 55, y: 13 },
    { key: 'floorStripe', x: 50, y: 13 }, { key: 'floorStripe', x: 48, y: 17 }, { key: 'floorStripe', x: 50, y: 17 }, { key: 'floorStripe', x: 52, y: 17 },
    { key: 'floorArrow', x: 50, y: 15 }, { key: 'floorArrow', x: 51, y: 15 },
    // Quartermaster
    { key: 'deskPc', x: 22, y: 6 }, { key: 'chair', x: 23, y: 7 }, { key: 'fileCabinet', x: 24, y: 6 }, { key: 'papers', x: 25, y: 8 },
    { key: 'glassWall', x: 22, y: 9 }, { key: 'glassWall', x: 23, y: 9 }, { key: 'glassWall', x: 24, y: 9 }, { key: 'glassWall', x: 25, y: 9 },
    { key: 'clock', x: 24, y: 5 }, { key: 'poster', x: 26, y: 5 },
    // Cold Store
    { key: 'freezer', x: 31, y: 9 }, { key: 'freezer', x: 39, y: 9 }, { key: 'freezer', x: 41, y: 9 },
    { key: 'freezer', x: 24, y: 12 }, { key: 'freezer', x: 26, y: 12 }, { key: 'freezer', x: 35, y: 12 }, { key: 'freezer', x: 37, y: 12 },
    { key: 'wallPipes', x: 31, y: 5 }, { key: 'wallVent', x: 35, y: 5 }, { key: 'wallGauge', x: 36, y: 6 }, { key: 'wallSign', x: 38, y: 5 }, { key: 'wallGauge', x: 42, y: 6 },
    { key: 'icePile', x: 22, y: 14 }, { key: 'icePile', x: 40, y: 14 }, { key: 'icePile', x: 38, y: 10 }, { key: 'barrel', x: 22, y: 13 },
    // Night office: someone lived here
    { key: 'desk', x: 10, y: 7 }, { key: 'chair', x: 10, y: 8 }, { key: 'bookshelf', x: 13, y: 7 }, { key: 'bookshelf', x: 15, y: 7 },
    { key: 'plant', x: 9, y: 12 }, { key: 'plant', x: 19, y: 7 }, { key: 'bed', x: 9, y: 9 }, { key: 'papers', x: 13, y: 10 },
    { key: 'poster', x: 12, y: 6 }, { key: 'clock', x: 17, y: 6 }, { key: 'stain', x: 15, y: 10 },
  ],
  drones: [
    // West loop: top lane, cross aisle, bottom lane, and a look down the middle lane.
    { id: 'orderly-bay-1', type: 'orderly', zone: 'bay', route: [[15, 21], [30, 21], [30, 29], [18, 29], [18, 25], [22, 25], [22, 21]] },
    // East loop: past the reactor gate, round the yard, back by the bottom lane.
    { id: 'orderly-bay-2', type: 'orderly', zone: 'bay', route: [[43, 24], [43, 28], [31, 28], [31, 21], [53, 21], [53, 24]] },
    { id: 'orderly-cold', type: 'orderly', zone: 'cold', route: [[33, 11], [33, 8], [30, 8], [30, 11], [23, 11], [41, 11]] },
    { id: 'porter-bay-escape', type: 'porter', zone: 'bay', route: [[25, 25], [42, 25]], pingPong: true, escapeOnly: true },
  ],
  cameras: [],
  lights: [
    { x: 7, y: 24, r: 5, zone: null, tint: 'warm', power: 0.45 },
    // Bay: bright at the lane mouths, the cross aisle, the gate and the yard
    { x: 18, y: 21, r: 5, zone: 'bay', tint: 'cold' },
    { x: 31, y: 22, r: 7, zone: 'bay', tint: 'white' },
    { x: 23, y: 25, r: 5, zone: 'bay', tint: 'cold' },
    { x: 39, y: 21, r: 5, zone: 'bay', tint: 'cold', flicker: true },
    { x: 30, y: 29, r: 5, zone: 'bay', tint: 'cold' },
    { x: 43, y: 27, r: 6, zone: 'bay', tint: 'cold' },
    { x: 50, y: 15, r: 7, zone: 'bay', tint: 'white' },
    { x: 53, y: 23, r: 5, zone: 'bay', tint: 'cold' },
    { x: 54, y: 28, r: 5, zone: 'bay', tint: 'cold' },
    { x: 18, y: 31, r: 4, zone: 'bay', tint: 'cold', power: 0.8 },
    // Cold Store
    { x: 24, y: 7, r: 4, zone: 'cold', tint: 'warm', power: 0.8 },
    { x: 26, y: 11, r: 5, zone: 'cold', tint: 'teal' },
    { x: 32, y: 13, r: 5, zone: 'cold', tint: 'cold' },
    { x: 40, y: 7, r: 5, zone: 'cold', tint: 'white' },
    { x: 41, y: 11, r: 4, zone: 'cold', tint: 'teal' },
    // Night office
    { x: 12, y: 9, r: 7, zone: null, tint: 'warm', power: 0.8 },
  ],
};
