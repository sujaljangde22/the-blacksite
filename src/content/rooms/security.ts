import type { RoomDef } from '../../core/types';

/**
 * Security: cameras, a Porter, and control of the grid.
 * South-west: the stair landing with the panel, the coolant duct and, through the cable room, the hatch.
 * North of it: the checkpoint hall around the glass guard booth, with the evidence cage on its north side.
 * East, past the laser corridor: the control room, the server hall and the director's office, joined in a ring.
 */
export const security: RoomDef = {
  id: 'security',
  name: 'Security',
  grid: [
    '############################################################', // 00
    '############################################################', // 01
    '############################################################', // 02
    '################........####################################', // 03
    '################........####################################', // 04
    '################........####################################', // 05
    '################........####################################', // 06
    '####.....########::###################....................##', // 07
    '####.....########::###################....................##', // 08
    '####.....########::###################....................##', // 09
    '####.........................#########....................##', // 10
    '####.........................#########....................##', // 11
    '####.........................#########....................##', // 12
    '####.........................::::::###....................##', // 13
    '####.........................::::::###....................##', // 14
    '####.........................#########....................##', // 15
    '####.........................#########....................##', // 16
    '####.........................#########....................##', // 17
    '############.......###....#############:::###########..#####', // 18
    '############.......###....#############:::###########..#####', // 19
    '############.......####################:::###########..#####', // 20
    '##::::::####.......###################::::::::::#####..#####', // 21
    '##::::::####.......###################::::::::::##........##', // 22
    '##::::::##...........#################::::::::::##........##', // 23
    '##::::::##...........#################::::::::::##........##', // 24
    '##::::::::...........#################::::::::::::........##', // 25
    '##::::::::...........#################::::::::::::........##', // 26
    '##::::::##...........#################::::::::::##........##', // 27
    '######################################::::::::::##........##', // 28
    '######################################::::::::::############', // 29
    '############################################################', // 30
    '##############..############################################', // 31
    '##############..############################################', // 32
    '############################################################', // 33
  ],
  zones: [
    { zone: 'check', x: 4, y: 1, w: 25, h: 19 },
    { zone: 'check', x: 29, y: 11, w: 8, h: 5 },
    { zone: 'control', x: 37, y: 4, w: 22, h: 27 },
  ],
  spawns: {
    'from-storage': { x: 14, y: 26, dir: 'n' },
    'from-hatch': { x: 3, y: 23, dir: 's' },
  },
  objects: [
    // Stair landing
    { kind: 'exit', id: 'exit-storage', x: 14, y: 31, w: 2, h: 2, to: 'storage', spawn: 'from-security' },
    { kind: 'door', id: 'security-storage', x: 14, y: 28, w: 2, h: 3, axis: 'h', zone: 'cold', crossRoom: true },
    { kind: 'panel', id: 'panel-security-a', x: 11, y: 23, group: 'security' },
    { kind: 'duct', id: 'duct-check', x: 20, y: 22, to: { room: 'storage', duct: 'duct-cold' }, fanZone: 'cold', face: 's' },
    { kind: 'hide', id: 'locker-landing', x: 20, y: 27, style: 'locker' },
    // Cable room
    { kind: 'hatch', id: 'hatch-security', x: 3, y: 21, to: { room: 'lab', spawn: 'from-hatch' } },
    { kind: 'hide', id: 'locker-cable', x: 7, y: 21, style: 'locker' },

    // Checkpoint hall
    { kind: 'log', id: 'log05', x: 17, y: 13, log: 'log05' },
    { kind: 'machine', id: 'printer-desk', x: 4, y: 7, w: 1, h: 1, zone: 'check', style: 'printer' },
    { kind: 'hide', id: 'locker-hall', x: 9, y: 10, style: 'locker' },
    { kind: 'hide', id: 'locker-niche', x: 25, y: 18, style: 'locker' },
    { kind: 'bin', id: 'bin-hall', x: 4, y: 17 },
    { kind: 'terminal', id: 'term-laser', x: 28, y: 10, terminal: 'laser', zone: 'check' },
    { kind: 'laser', id: 'laser', x: 30, y: 13, w: 4, h: 2, axis: 'v', zone: 'check' },
    // Evidence cage
    { kind: 'door', id: 'cage-door', x: 21, y: 7, w: 2, h: 3, axis: 'h', zone: 'check' },
    { kind: 'pickup', id: 'card2', x: 18, y: 5, item: 'card2' },

    // Control room
    { kind: 'door', id: 'control-door', x: 35, y: 13, w: 3, h: 2, axis: 'v', zone: null },
    { kind: 'panel', id: 'panel-security-b', x: 38, y: 11, group: 'security' },
    { kind: 'terminal', id: 'term-grid', x: 48, y: 7, terminal: 'grid', zone: 'control' },
    { kind: 'hide', id: 'locker-foyer', x: 38, y: 17, style: 'locker' },
    { kind: 'hide', id: 'locker-screens', x: 52, y: 7, style: 'locker' },
    { kind: 'machine', id: 'printer-control', x: 57, y: 17, w: 1, h: 1, zone: 'control', style: 'printer' },
    // Server hall and office
    { kind: 'hide', id: 'locker-server', x: 47, y: 29, style: 'locker' },
    { kind: 'hide', id: 'locker-office', x: 57, y: 22, style: 'locker' },
    { kind: 'log', id: 'log06', x: 54, y: 25, log: 'log06' },
    { kind: 'bin', id: 'bin-server', x: 38, y: 29 },
  ],
  decor: [
    // Stair landing
    { key: 'wallSign', x: 10, y: 21 }, { key: 'wallGauge', x: 19, y: 22 }, { key: 'floorStripe', x: 14, y: 27 },
    { key: 'bench', x: 17, y: 27 }, { key: 'plant', x: 12, y: 27 }, { key: 'floorArrow', x: 15, y: 24, flip: true }, { key: 'papers', x: 18, y: 24 },
    // Gate: glass, turnstile, glass
    { key: 'glassWall', x: 12, y: 21 }, { key: 'turnstile', x: 15, y: 21 }, { key: 'glassWall', x: 18, y: 21 },
    { key: 'glassWall', x: 12, y: 20 }, { key: 'glassWall', x: 18, y: 20 }, { key: 'floorStripe', x: 13, y: 19 }, { key: 'floorStripe', x: 16, y: 19 },
    // Cable room
    { key: 'serverRack', x: 4, y: 23 }, { key: 'serverRack', x: 5, y: 23 }, { key: 'serverRack', x: 4, y: 24 }, { key: 'serverRack', x: 5, y: 24 },
    { key: 'wallCable', x: 2, y: 19 }, { key: 'wallPipes', x: 4, y: 19 }, { key: 'wallVent', x: 7, y: 20 }, { key: 'cables', x: 4, y: 22 }, { key: 'cables', x: 6, y: 26 }, { key: 'drain', x: 3, y: 25 },

    // Waiting bay
    { key: 'bench', x: 5, y: 7 }, { key: 'plant', x: 8, y: 7 }, { key: 'poster', x: 5, y: 6 }, { key: 'clock', x: 6, y: 6 }, { key: 'poster', x: 7, y: 6 },
    { key: 'bench', x: 4, y: 13 }, { key: 'bench', x: 4, y: 15 }, { key: 'papers', x: 6, y: 14 },
    // Guard booth: glass all round, open to the north
    ...[12, 13, 14, 17, 18, 19].map((x) => ({ key: 'glassWall' as const, x, y: 12 })),
    ...[12, 13, 14, 15, 16, 17, 18, 19].map((x) => ({ key: 'glassWall' as const, x, y: 15 })),
    { key: 'glassWall', x: 12, y: 13 }, { key: 'glassWall', x: 12, y: 14 }, { key: 'glassWall', x: 19, y: 13 }, { key: 'glassWall', x: 19, y: 14 },
    { key: 'console', x: 13, y: 14 }, { key: 'chair', x: 14, y: 13 }, { key: 'fileCabinet', x: 18, y: 13 },
    // Hall: pillars and gun lockers break the view
    { key: 'pillar', x: 8, y: 12 }, { key: 'pillar', x: 8, y: 15 }, { key: 'pillar', x: 23, y: 12 },
    { key: 'gunLocker', x: 23, y: 15 }, { key: 'gunLocker', x: 25, y: 15 },
    { key: 'wallScreens', x: 10, y: 8 }, { key: 'wallSign', x: 19, y: 8 }, { key: 'wallSign', x: 26, y: 9 }, { key: 'wallGauge', x: 23, y: 9 }, { key: 'wallVent', x: 28, y: 9 },
    { key: 'floorArrow', x: 26, y: 13 }, { key: 'floorArrow', x: 27, y: 14 }, { key: 'floorStripe', x: 27, y: 12 }, { key: 'stain', x: 10, y: 13 },
    { key: 'crate', x: 22, y: 19 }, { key: 'puddle', x: 23, y: 18 },
    // Evidence cage
    { key: 'cage', x: 17, y: 8 }, { key: 'cage', x: 18, y: 8 },
    { key: 'shelf', x: 16, y: 3 }, { key: 'fileCabinet', x: 20, y: 3 }, { key: 'gunLocker', x: 22, y: 3 }, { key: 'crate', x: 16, y: 6 }, { key: 'crate', x: 23, y: 6 },
    { key: 'wallSign', x: 20, y: 1 }, { key: 'papers', x: 20, y: 5 },

    // Control room: racks screen the door, desks face the wall of screens
    ...[11, 12, 13, 14, 15].map((y) => ({ key: 'serverRack' as const, x: 42, y })),
    { key: 'wallScreens', x: 43, y: 5 }, { key: 'wallScreens', x: 46, y: 5 }, { key: 'wallScreens', x: 49, y: 5 }, { key: 'wallScreens', x: 53, y: 5 },
    { key: 'clock', x: 52, y: 6 }, { key: 'wallSign', x: 39, y: 5 }, { key: 'wallCable', x: 56, y: 5 }, { key: 'fuseBox', x: 38, y: 6 },
    { key: 'console', x: 45, y: 10 }, { key: 'console', x: 48, y: 10 }, { key: 'console', x: 53, y: 10 },
    { key: 'console', x: 45, y: 13 }, { key: 'console', x: 48, y: 13 }, { key: 'console', x: 53, y: 13 },
    { key: 'chair', x: 46, y: 11 }, { key: 'chair', x: 49, y: 11 }, { key: 'chair', x: 54, y: 11 }, { key: 'chair', x: 46, y: 14 }, { key: 'chair', x: 50, y: 14 }, { key: 'chair', x: 53, y: 14 },
    { key: 'cables', x: 39, y: 13 }, { key: 'papers', x: 51, y: 12 }, { key: 'plant', x: 57, y: 7 }, { key: 'cabinet', x: 47, y: 17 }, { key: 'fileCabinet', x: 49, y: 17 }, { key: 'plant', x: 50, y: 17 },
    // Server hall
    ...[40, 41, 42, 43, 44, 45].flatMap((x) => [{ key: 'serverRack' as const, x, y: 23 }, { key: 'serverRack' as const, x, y: 26 }]),
    { key: 'wallCable', x: 42, y: 19 }, { key: 'wallVent', x: 44, y: 20 }, { key: 'wallPipes', x: 45, y: 19 },
    { key: 'cables', x: 41, y: 24 }, { key: 'cables', x: 44, y: 27 }, { key: 'puddle', x: 42, y: 28 },
    // Director's office
    { key: 'deskPc', x: 52, y: 24 }, { key: 'desk', x: 54, y: 24 }, { key: 'chair', x: 53, y: 23 }, { key: 'bookshelf', x: 50, y: 22 }, { key: 'fileCabinet', x: 56, y: 22 },
    { key: 'plant', x: 57, y: 28 }, { key: 'plant', x: 50, y: 28 }, { key: 'poster', x: 51, y: 21 }, { key: 'clock', x: 56, y: 21 }, { key: 'papers', x: 55, y: 26 }, { key: 'stain', x: 52, y: 26 },
  ],
  drones: [
    // Round the guard booth. In the dark its lamp is the only light in the hall.
    { id: 'porter-check', type: 'porter', zone: 'check', route: [[10, 16], [10, 11], [21, 11], [21, 16]] },
    // Round the desks, a look into the server hall, then back past the door.
    { id: 'orderly-control', type: 'orderly', zone: 'control', route: [[44, 8], [56, 8], [56, 16], [40, 16], [40, 20], [40, 9]] },
    // Escape only: circles the racks beside the hatch.
    { id: 'porter-cable-escape', type: 'porter', zone: 'check', route: [[3, 22], [6, 22], [6, 25], [3, 25]], escapeOnly: true },
  ],
  cameras: [
    // Hall and cage door.
    { id: 'cam-1', x: 14, y: 9, zone: 'check', angle: 65, sweep: 100, period: 11 },
    // Laser terminal and corridor mouth. The terminal is clear for about two thirds of each sweep.
    { id: 'cam-2', x: 25, y: 9, zone: 'check', angle: 80, sweep: 120, period: 10 },
  ],
  lights: [
    { x: 14, y: 25, r: 6, zone: null, tint: 'cold', power: 0.45 },
    { x: 5, y: 26, r: 6, zone: null, tint: 'warm', power: 0.45 },
    // Checkpoint: the gate, the booth, the cage and the corridor mouth are bright, the corners are not
    { x: 15, y: 19, r: 4, zone: 'check', tint: 'cold', power: 0.8 },
    { x: 7, y: 11, r: 5, zone: 'check', tint: 'cold', flicker: true },
    { x: 15, y: 13, r: 6, zone: 'check', tint: 'white' },
    { x: 24, y: 11, r: 6, zone: 'check', tint: 'cold' },
    { x: 19, y: 4, r: 5, zone: 'check', tint: 'cold' },
    { x: 33, y: 13, r: 4, zone: 'check', tint: 'cold' },
    // Control room, server aisles, office
    { x: 47, y: 8, r: 7, zone: 'control', tint: 'teal' },
    { x: 55, y: 12, r: 5, zone: 'control', tint: 'cold' },
    { x: 47, y: 15, r: 5, zone: 'control', tint: 'cold' },
    { x: 40, y: 14, r: 5, zone: 'control', tint: 'cold' },
    { x: 43, y: 21, r: 5, zone: 'control', tint: 'teal' },
    { x: 46, y: 25, r: 4, zone: 'control', tint: 'teal' },
    { x: 53, y: 25, r: 5, zone: 'control', tint: 'warm' },
  ],
};
