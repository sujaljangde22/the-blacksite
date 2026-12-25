import type { RoomDef } from '../../core/types';

/**
 * Lift Lobby. The last stand: call the lift, then stay out of sight for twenty seconds.
 * Two islands (the desk booth and the east wall) give two loops that share the floor in front of the lift.
 * The panel is in the far west corner, so choosing between the lift and the panel means crossing the room.
 * Daylight falls down the shaft by the lift. It needs no power, so that spot is never dark.
 */
export const lift: RoomDef = {
  id: 'lift',
  name: 'Lift Lobby',
  grid: [
    '                                        ',
    '                                        ',
    '                                        ',
    '########################################',
    '########################################',
    '########################################',
    '##,,,,,,,,,,,,,,,,,,,,,,,,::::::,,::::##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,::::::,,::::##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,::::::,,::::##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##',
    '##,,,,,,,,,,,,,########,,,,,,,,,,,,,,,##',
    '##,,,,,,,,,,,,,########,,,,,,,,##,,,,,##',
    '#######,,,,,,,,########,,,,,,,,##,,,,,##',
    '#######,,,,,,,,........,,,,,,,,##,,,,,##',
    '#######,,,,,,,,........,,,,,,,,##,,,,,##',
    '##,,,,,,,,,,,,,##....##,,,,,,,,##,,,,,##',
    '##,,,,,,,,,,,,,########,,,,,,,,##,,,,,##',
    '##,,,,,,,,,,,,,########,,,,,,,,##,,,,,##',
    '##,,,,,,,,,,,,,########,,,,,,,,,,,,,,,##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##',
    '##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##',
    '########################################',
    '    ######                              ',
    '    ######                              ',
    '    ##,,##                              ',
    '    ######                              ',
  ],
  zones: [{ zone: 'lobby', x: 2, y: 6, w: 36, h: 17 }],
  spawns: { 'from-lab': { x: 6, y: 21, dir: 'n' } },
  objects: [
    { id: 'lift-lab', kind: 'door', axis: 'h', x: 6, y: 23, w: 2, h: 3, zone: 'lobby', crossRoom: true },
    { id: 'exit-lab', kind: 'exit', x: 6, y: 26, w: 2, h: 1, to: 'lab', spawn: 'from-lift' },
    { id: 'lift', kind: 'lift', x: 27, y: 3, w: 4, h: 3 },
    { id: 'lift-call', kind: 'switch', action: 'liftCall', x: 32, y: 6, zone: 'lobby' },
    { id: 'panel-lift', kind: 'panel', x: 8, y: 6, group: 'lift' },
    { id: 'log10', kind: 'log', x: 25, y: 7, log: 'log10' },
    { id: 'hide-booth', kind: 'hide', style: 'locker', x: 20, y: 15 },
    { id: 'hide-west', kind: 'hide', style: 'gurney', x: 2, y: 11 },
    { id: 'hide-east', kind: 'hide', style: 'locker', x: 37, y: 15 },
    { id: 'hide-south', kind: 'hide', style: 'locker', x: 37, y: 22 },
    { id: 'hide-entrance', kind: 'hide', style: 'locker', x: 2, y: 15 },
    { id: 'grit-east', kind: 'debris', style: 'scrap', x: 34, y: 10, w: 2, h: 2 },
    { id: 'grit-west', kind: 'debris', style: 'scrap', x: 11, y: 14, w: 2, h: 2 },
  ],
  decor: [
    // around the lift
    { key: 'wallSign', x: 24, y: 4 }, { key: 'clock', x: 25, y: 5 }, { key: 'floorStripe', x: 27, y: 7 }, { key: 'floorStripe', x: 29, y: 7 },
    { key: 'pillar', x: 24, y: 11 }, { key: 'pillar', x: 29, y: 11 }, { key: 'pillar', x: 24, y: 17 }, { key: 'pillar', x: 29, y: 17 },
    { key: 'bench', x: 27, y: 13 }, { key: 'bench', x: 27, y: 15 }, { key: 'trolley', x: 27, y: 18 }, { key: 'papers', x: 27, y: 12 }, { key: 'puddle', x: 27, y: 9 },
    // ladder corner
    { key: 'wallPipes', x: 34, y: 4 }, { key: 'barrel', x: 37, y: 6 }, { key: 'crate', x: 37, y: 7 }, { key: 'wallVent', x: 33, y: 5 },
    // east side
    { key: 'pillar', x: 34, y: 13 }, { key: 'crateStack', x: 36, y: 18 }, { key: 'trolley', x: 33, y: 22 }, { key: 'stain', x: 35, y: 16 },
    // booth
    { key: 'deskPc', x: 19, y: 13 }, { key: 'chair', x: 19, y: 14 }, { key: 'plant', x: 17, y: 15 }, { key: 'glassWall', x: 22, y: 13 }, { key: 'glassWall', x: 22, y: 14 }, { key: 'clock', x: 18, y: 12 }, { key: 'papers', x: 18, y: 15 },
    { key: 'window', x: 16, y: 17 }, { key: 'poster', x: 20, y: 18 }, { key: 'wallSign', x: 20, y: 17 }, { key: 'poster', x: 17, y: 12 },
    // panel corner
    { key: 'fuseBox', x: 11, y: 5 }, { key: 'wallCable', x: 9, y: 4 }, { key: 'wallPipes', x: 3, y: 4 }, { key: 'plant', x: 2, y: 6 }, { key: 'bench', x: 4, y: 6 }, { key: 'cables', x: 6, y: 7 }, { key: 'pillar', x: 10, y: 9 }, { key: 'pillar', x: 5, y: 9 },
    { key: 'window', x: 12, y: 4 }, { key: 'window', x: 18, y: 4 }, { key: 'plant', x: 17, y: 6 }, { key: 'bench', x: 18, y: 6 },
    // entrance
    { key: 'turnstile', x: 9, y: 17 }, { key: 'turnstile', x: 9, y: 20 }, { key: 'pillar', x: 5, y: 17 }, { key: 'pillar', x: 11, y: 19 }, { key: 'poster', x: 4, y: 14 }, { key: 'wallSign', x: 5, y: 13 }, { key: 'floorArrow', x: 7, y: 19 },
    { key: 'bench', x: 2, y: 19 }, { key: 'plant', x: 2, y: 22 }, { key: 'stain', x: 12, y: 21 }, { key: 'papers', x: 4, y: 20 }, { key: 'bench', x: 17, y: 22 }, { key: 'bench', x: 20, y: 22 }, { key: 'drain', x: 19, y: 20 },
  ],
  drones: [
    { id: 'orderly-lobby', type: 'orderly', zone: 'lobby', route: [[25, 8], [13, 8], [13, 20], [25, 20]] },
    // It passes right by the call button on every lap, so nobody can call the lift and just stand there.
    { id: 'porter-lobby', type: 'porter', zone: 'lobby', escapeOnly: true, route: [[33, 7], [33, 20], [30, 20], [30, 7]] },
  ],
  cameras: [],
  lights: [
    // daylight down the shaft
    { x: 28, y: 7, r: 6, zone: null, tint: 'cold', power: 0.6 },
    { x: 7, y: 21, r: 4, zone: null, tint: 'warm', power: 0.45 },
    { x: 8, y: 8, r: 4, zone: null, tint: 'warm', power: 0.45 },
    { x: 7, y: 18, r: 5, zone: 'lobby', tint: 'cold' },
    { x: 13, y: 9, r: 5, zone: 'lobby', tint: 'cold' },
    { x: 14, y: 20, r: 5, zone: 'lobby', tint: 'cold' },
    { x: 19, y: 14, r: 4, zone: 'lobby', tint: 'warm', power: 0.8 },
    { x: 23, y: 8, r: 5, zone: 'lobby', tint: 'cold' },
    { x: 26, y: 20, r: 6, zone: 'lobby', tint: 'cold', flicker: true },
    { x: 35, y: 9, r: 5, zone: 'lobby', tint: 'cold' },
    { x: 34, y: 18, r: 5, zone: 'lobby', tint: 'cold' },
  ],
};
