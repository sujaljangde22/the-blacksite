import type { RoomDef } from '../../core/types';

/**
 * Laboratory. Teaches moving, hiding, light, noise and swapping the power.
 *
 *   foyer (sealed lift) --- hall, panel ---glass---  observation   closet   | storage door
 *     | ward door            |                      corridor ------------------+
 *   washroom (duct)          | test door ---------- west aisle [cell] middle aisle | office (duct)
 *   ward, beds (start)       hatch                  test floor with four bays ------ office door
 *
 * The orderly circles the test cell: down the west aisle, along the test floor, up the middle aisle, back along the corridor.
 */
export const lab: RoomDef = {
  id: 'lab',
  name: 'Laboratory',
  grid: [
    '        ######                ###############               ',
    '        ######                #######################       ',
    '        ######                #######################       ',
    '        ##,,##                ##...........##########       ',
    ' ###############################...........##,,,,,,##       ',
    ' ###############################...........##,,,,,,######   ',
    ' ###############################...........##,,,,,,######   ',
    ' ##,,,,,,,,,,,,,,,,,.........###...........##,,,,,,######   ',
    ' ##,,,,,,,,,,,,,,,,,.........###...........##,,,,,,##,,##   ',
    ' ##,,,,,,,,,,,,,,,,,.........#####....##..####,,############',
    ' ##,,,,,,,,,,,,,,,,,.........#####....##..####,,############',
    ' ##,,,,,,,,,,,,,,,,,.........#####....##..####,,############',
    ' ##,,,,,,,,,,,,,,,,,.........##___________________________##',
    ' #######################.......___________________________##',
    ' #######################.......___________________________##',
    ' #######################.....##___________________________##',
    ' ##______##_________##.......##_____#########____###########',
    ' ##_________________##.......##_____#########____###########',
    ' ##_________________####.....##_____#########____###########',
    ' ##______##_________####.....##_____##_____##____.........##',
    ' ##########_________####.....##__________________.........##',
    ' ##########_________##.......##__________________.........##',
    ' ##########_________##.......##_____##_____##____.........##',
    ' ##_________________####.....##_____####__###____.........##',
    ' ##_________________####.....##_____####__###____###########',
    ' ##_________________####.....##_____####__###____###########',
    ' ##_________________##:::::::##__________________###########',
    ' ##_________________##:::::::##___________________________##',
    ' ##_________________##:::::::##___________________________##',
    ' ##_________________###########___________________________##',
    ' ##_________________###########___________________________##',
    ' ##_________________##       ##______##:::::##_____##_____##',
    ' ##_________________##       ##______##:::::##_____##_____##',
    ' ##_________________##       ##______##:::::##_____##_____##',
    ' #####################       ###############################',
    ' #####################       ###############################',
  ],
  zones: [
    { zone: 'ward', x: 3, y: 16, w: 17, h: 18 },
    { zone: 'test', x: 31, y: 3, w: 27, h: 31 },
  ],
  spawns: {
    start: { x: 5, y: 32, dir: 'n' },
    'from-storage': { x: 53, y: 13, dir: 's' },
    'from-hatch': { x: 25, y: 27, dir: 's' },
    'from-lift': { x: 10, y: 8, dir: 's' },
  },
  objects: [
    // ways out
    { id: 'lab-lift', kind: 'door', axis: 'h', x: 10, y: 4, w: 2, h: 3, zone: 'lobby', crossRoom: true },
    { id: 'exit-lift', kind: 'exit', x: 10, y: 3, w: 2, h: 1, to: 'lift', spawn: 'from-lab' },
    { id: 'lab-storage', kind: 'door', axis: 'h', x: 53, y: 9, w: 2, h: 3, zone: 'ward', card: 'card1', crossRoom: true },
    { id: 'exit-storage', kind: 'exit', x: 53, y: 8, w: 2, h: 1, to: 'storage', spawn: 'from-lab' },
    { id: 'hatch-lab', kind: 'hatch', x: 25, y: 26, to: { room: 'security', spawn: 'from-hatch' } },
    // hall
    { id: 'panel-lab', kind: 'panel', x: 26, y: 7, group: 'lab' },
    { id: 'lab-ward-door', kind: 'door', axis: 'h', x: 16, y: 13, w: 2, h: 3, zone: null },
    { id: 'lab-test-door', kind: 'door', axis: 'v', x: 29, y: 18, w: 2, h: 2, zone: null },
    { id: 'hide-hall', kind: 'hide', style: 'locker', x: 28, y: 7 },
    { id: 'hide-alcove', kind: 'hide', style: 'gurney', x: 22, y: 16 },
    { id: 'hide-foyer', kind: 'hide', style: 'locker', x: 4, y: 7 },
    // ward
    { id: 'log01', kind: 'log', x: 15, y: 20, log: 'log01' },
    { id: 'duct-ward', kind: 'duct', x: 6, y: 15, face: 's', fanZone: 'ward', to: { room: 'lab', duct: 'duct-office' } },
    { id: 'hide-ward-gurney', kind: 'hide', style: 'gurney', x: 9, y: 28 },
    { id: 'hide-ward-locker', kind: 'hide', style: 'locker', x: 19, y: 16 },
    { id: 'glass-ward', kind: 'debris', style: 'glass', x: 13, y: 27, w: 2, h: 2 },
    // test wing
    { id: 'lab-office', kind: 'door', axis: 'h', x: 54, y: 24, w: 2, h: 3, zone: 'test' },
    { id: 'card1', kind: 'pickup', x: 55, y: 20, item: 'card1' },
    { id: 'log02', kind: 'log', x: 56, y: 22, log: 'log02' },
    { id: 'duct-office', kind: 'duct', x: 52, y: 18, face: 's', fanZone: 'ward', to: { room: 'lab', duct: 'duct-ward' } },
    { id: 'glass-office', kind: 'debris', style: 'glass', x: 51, y: 19, w: 3, h: 2 },
    { id: 'hide-office', kind: 'hide', style: 'locker', x: 56, y: 19 },
    { id: 'hide-cell', kind: 'hide', style: 'gurney', x: 38, y: 22 },
    { id: 'hide-bay-1', kind: 'hide', style: 'locker', x: 31, y: 33 },
    { id: 'hide-bay-3', kind: 'hide', style: 'locker', x: 50, y: 33 },
    { id: 'hide-closet', kind: 'hide', style: 'locker', x: 50, y: 4 },
    { id: 'hide-watch', kind: 'hide', style: 'locker', x: 42, y: 3 },
    { id: 'centrifuge', kind: 'machine', style: 'centrifuge', x: 41, y: 32, w: 2, h: 2, zone: 'test' },
  ],
  decor: [
    // foyer
    { key: 'wallSign', x: 12, y: 5 }, { key: 'wallGauge', x: 9, y: 6 }, { key: 'wallPipes', x: 5, y: 5 }, { key: 'poster', x: 15, y: 6 }, { key: 'clock', x: 8, y: 5 },
    { key: 'floorStripe', x: 10, y: 8 }, { key: 'pillar', x: 7, y: 10 }, { key: 'pillar', x: 14, y: 10 }, { key: 'bench', x: 8, y: 11 }, { key: 'bench', x: 12, y: 11 },
    { key: 'plant', x: 3, y: 7 }, { key: 'trolley', x: 3, y: 12 }, { key: 'plant', x: 18, y: 7 }, { key: 'stain', x: 4, y: 9 }, { key: 'papers', x: 11, y: 10 },
    { key: 'turnstile', x: 20, y: 7 }, { key: 'turnstile', x: 20, y: 10 },
    // hall
    { key: 'fuseBox', x: 25, y: 6 }, { key: 'wallCable', x: 23, y: 5 }, { key: 'wallSign', x: 26, y: 5 }, { key: 'cables', x: 24, y: 8 },
    { key: 'glassWall', x: 30, y: 13 }, { key: 'glassWall', x: 30, y: 14 },
    { key: 'floorArrow', x: 26, y: 17 }, { key: 'bench', x: 22, y: 21 }, { key: 'wheelchair', x: 28, y: 22 }, { key: 'papers', x: 25, y: 20 }, { key: 'puddle', x: 26, y: 24 },
    { key: 'crate', x: 22, y: 26 }, { key: 'barrel', x: 28, y: 26 }, { key: 'barrel', x: 28, y: 27 }, { key: 'wallVent', x: 23, y: 20 }, { key: 'poster', x: 22, y: 15 }, { key: 'trolley', x: 24, y: 19 }, { key: 'plant', x: 24, y: 13 }, { key: 'stain', x: 26, y: 21 },
    // washroom
    { key: 'sink', x: 3, y: 16 }, { key: 'sink', x: 7, y: 16 }, { key: 'wallPipes', x: 3, y: 14 }, { key: 'drain', x: 5, y: 18 }, { key: 'puddle', x: 6, y: 19 }, { key: 'poster', x: 8, y: 15 },
    // nurse station
    { key: 'cabinet', x: 12, y: 16 }, { key: 'fileCabinet', x: 11, y: 16 }, { key: 'desk', x: 12, y: 19 }, { key: 'deskPc', x: 14, y: 19 }, { key: 'chair', x: 13, y: 18 },
    { key: 'clock', x: 14, y: 14 }, { key: 'wallScreens', x: 11, y: 14 }, { key: 'wallSign', x: 18, y: 14 }, { key: 'papers', x: 13, y: 21 }, { key: 'curtainRail', x: 11, y: 23 },
    // bed bays
    { key: 'bed', x: 4, y: 23 }, { key: 'curtain', x: 6, y: 23 }, { key: 'bed', x: 8, y: 23 }, { key: 'monitorCart', x: 9, y: 23 }, { key: 'ivStand', x: 3, y: 23 },
    { key: 'wallCable', x: 4, y: 21 }, { key: 'wallGauge', x: 8, y: 22 }, { key: 'wallSign', x: 6, y: 21 },
    { key: 'bed', x: 4, y: 32 }, { key: 'ivStand', x: 3, y: 32 }, { key: 'curtain', x: 6, y: 32 }, { key: 'bed', x: 8, y: 32 }, { key: 'monitorCart', x: 9, y: 33 }, { key: 'curtain', x: 10, y: 32 },
    { key: 'bed', x: 12, y: 32 }, { key: 'ivStand', x: 13, y: 33 }, { key: 'curtain', x: 14, y: 32 }, { key: 'bed', x: 16, y: 32 }, { key: 'cabinet', x: 18, y: 33 },
    { key: 'wheelchair', x: 19, y: 27 }, { key: 'fallenLight', x: 13, y: 29 }, { key: 'stain', x: 8, y: 30 }, { key: 'drain', x: 11, y: 26 }, { key: 'cables', x: 16, y: 30 },
    // observation room
    { key: 'wallScreens', x: 33, y: 1 }, { key: 'wallScreens', x: 37, y: 1 }, { key: 'console', x: 34, y: 10 }, { key: 'plant', x: 37, y: 10 }, { key: 'chair', x: 35, y: 9 },
    { key: 'glassWall', x: 34, y: 11 }, { key: 'glassWall', x: 35, y: 11 }, { key: 'glassWall', x: 36, y: 11 }, { key: 'glassWall', x: 37, y: 11 },
    { key: 'deskPc', x: 32, y: 3 }, { key: 'chair', x: 33, y: 4 }, { key: 'bookshelf', x: 39, y: 3 }, { key: 'fileCabinet', x: 41, y: 3 }, { key: 'papers', x: 36, y: 6 }, { key: 'desk', x: 37, y: 6 }, { key: 'chair', x: 38, y: 5 }, { key: 'cables', x: 40, y: 7 }, { key: 'stain', x: 33, y: 6 },
    // supply closet
    { key: 'cabinet', x: 45, y: 4 }, { key: 'cabinet', x: 47, y: 4 }, { key: 'crate', x: 45, y: 8 }, { key: 'wheelchair', x: 50, y: 8 }, { key: 'wheelchair', x: 49, y: 8 }, { key: 'puddle', x: 47, y: 6 },
    // corridor
    { key: 'wallPipes', x: 42, y: 10 }, { key: 'poster', x: 38, y: 11 }, { key: 'wallVent', x: 49, y: 11 }, { key: 'wallSign', x: 51, y: 10 }, { key: 'wallSign', x: 55, y: 10 },
    { key: 'cabinet', x: 43, y: 12 }, { key: 'monitorCart', x: 38, y: 12 }, { key: 'floorArrow', x: 50, y: 14 }, { key: 'floorStripe', x: 53, y: 12 }, { key: 'tank', x: 56, y: 12 }, { key: 'stain', x: 39, y: 13 },
    // west aisle
    { key: 'cabinet', x: 31, y: 16 }, { key: 'ivStand', x: 35, y: 19 }, { key: 'trolley', x: 34, y: 24 }, { key: 'floorStripe', x: 31, y: 18 }, { key: 'floorStripe', x: 31, y: 19 }, { key: 'puddle', x: 34, y: 21 },
    // test cell
    { key: 'glassWall', x: 36, y: 20 }, { key: 'glassWall', x: 36, y: 21 }, { key: 'glassWall', x: 44, y: 20 }, { key: 'glassWall', x: 44, y: 21 },
    { key: 'bed', x: 40, y: 19 }, { key: 'monitorCart', x: 39, y: 19 }, { key: 'ivStand', x: 41, y: 19 }, { key: 'wallScreens', x: 38, y: 17 }, { key: 'wallGauge', x: 42, y: 18 }, { key: 'stain', x: 41, y: 21 },
    // test floor
    { key: 'wallScreens', x: 37, y: 24 }, { key: 'wallGauge', x: 42, y: 25 }, { key: 'poster', x: 44, y: 25 }, { key: 'cabinet', x: 37, y: 26 }, { key: 'labBench', x: 42, y: 26 },
    { key: 'labBench', x: 32, y: 33 }, { key: 'tank', x: 35, y: 32 }, { key: 'deskPc', x: 39, y: 33 }, { key: 'labBench', x: 46, y: 33 }, { key: 'cabinet', x: 53, y: 33 }, { key: 'tank', x: 56, y: 32 },
    { key: 'tank', x: 40, y: 29 }, { key: 'drain', x: 47, y: 30 }, { key: 'floorArrow', x: 51, y: 28 }, { key: 'window', x: 50, y: 25 }, { key: 'wallSign', x: 56, y: 25 },
    // office
    { key: 'glassWall', x: 49, y: 19 }, { key: 'glassWall', x: 49, y: 20 }, { key: 'glassWall', x: 49, y: 21 }, { key: 'glassWall', x: 49, y: 22 }, { key: 'glassWall', x: 49, y: 23 }, { key: 'bookshelf', x: 54, y: 19 }, { key: 'plant', x: 57, y: 19 }, { key: 'deskPc', x: 56, y: 21 }, { key: 'chair', x: 57, y: 22 },
    { key: 'fileCabinet', x: 57, y: 23 }, { key: 'cabinet', x: 51, y: 23 }, { key: 'papers', x: 53, y: 22 }, { key: 'poster', x: 54, y: 18 }, { key: 'clock', x: 55, y: 17 }, { key: 'wallCable', x: 56, y: 17 },
  ],
  drones: [
    { id: 'orderly-lab', type: 'orderly', zone: 'test', route: [[33, 14], [33, 28], [47, 28], [47, 21], [47, 14]] },
    { id: 'orderly-ward', type: 'orderly', zone: 'ward', escapeOnly: true, route: [[17, 18], [17, 25], [7, 26], [7, 30], [17, 30], [17, 25]] },
  ],
  cameras: [],
  lights: [
    // always on, dim: a trail out of the ward and along the hall
    { x: 6, y: 30, r: 4, zone: null, tint: 'warm', power: 0.45 },
    { x: 13, y: 29, r: 4, zone: null, tint: 'cold', power: 0.45, flicker: true },
    { x: 17, y: 17, r: 5, zone: null, tint: 'warm', power: 0.45 },
    { x: 11, y: 8, r: 6, zone: null, tint: 'cold', power: 0.45 },
    { x: 26, y: 8, r: 5, zone: null, tint: 'warm', power: 0.45 },
    { x: 26, y: 20, r: 4, zone: null, tint: 'cold', power: 0.4 },
    { x: 26, y: 27, r: 5, zone: null, tint: 'warm', power: 0.45 },
    // ward
    { x: 5, y: 27, r: 6, zone: 'ward', tint: 'white', flicker: true },
    { x: 14, y: 26, r: 6, zone: 'ward', tint: 'white' },
    { x: 15, y: 18, r: 6, zone: 'ward', tint: 'white' },
    { x: 5, y: 18, r: 4, zone: 'ward', tint: 'cold' },
    // door lamps on the circuit that feeds the door: this one glows in the dark wing once the ward has power
    { x: 54, y: 12, r: 4, zone: 'ward', tint: 'cold', power: 0.8 },
    { x: 11, y: 7, r: 4, zone: 'lobby', tint: 'cold', power: 0.8 },
    // test wing
    { x: 33, y: 13, r: 5, zone: 'test', tint: 'cold' },
    { x: 46, y: 13, r: 5, zone: 'test', tint: 'cold' },
    { x: 33, y: 23, r: 4, zone: 'test', tint: 'cold' },
    { x: 34, y: 28, r: 5, zone: 'test', tint: 'cold' },
    { x: 47, y: 27, r: 5, zone: 'test', tint: 'cold' },
    { x: 55, y: 28, r: 4, zone: 'test', tint: 'cold' },
    { x: 41, y: 21, r: 3, zone: 'test', tint: 'cold', power: 0.8, flicker: true },
    { x: 54, y: 21, r: 5, zone: 'test', tint: 'warm' },
    { x: 37, y: 5, r: 5, zone: 'test', tint: 'warm', power: 0.8 },
  ],
};
