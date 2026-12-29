import type { DecorPlace, RoomDef } from '../../core/types';

/** A run of coolant channel, two tiles wide, with gaps where a grating bridges it. */
const channel = (x: number, y0: number, y1: number, bridges: number[]): DecorPlace[] => {
  const out: DecorPlace[] = [];
  for (let y = y0; y <= y1; y++) if (!bridges.includes(y)) out.push({ key: 'coolantChannel', x, y }, { key: 'coolantChannel', x: x + 1, y });
  return out;
};

/**
 * Reactor: scale, and choosing what to light.
 * West: the airlock. Middle: the pump hall, cut into three strips by two coolant channels, with a railed gallery
 * along the north, a sump to the south and the sluice room behind it. East: the round core chamber, with the
 * control niche to the north and the observation niche to the south.
 */
export const reactor: RoomDef = {
  id: 'reactor',
  name: 'Reactor',
  grid: [
    '############################################################', // 00
    '############################################################', // 01
    '############################################################', // 02
    '#############################################......#########', // 03
    '################....................#########......#########', // 04
    '################....................#########......#########', // 05
    '################....................#########......#########', // 06
    '################....................#########......#########', // 07
    '#############.......................#######..........#######', // 08
    '#############.......................#####..............#####', // 09
    '#############....::.................####................####', // 10
    '#############....::.................####.......::.......####', // 11
    '#############.......................###......::::::......###', // 12
    '#####......##.......................###.....::::::::.....###', // 13
    '#####......##.......................##.....::::::::::.....##', // 14
    '#####......##.......................##.....::::::::::.....##', // 15
    '#..##......##.................::....##....::::::::::::....##', // 16
    '#..##......##.................::....##....::::::::::::....##', // 17
    '#####......##.......................##.....::::::::::.....##', // 18
    '#####......##.......................##.....::::::::::.....##', // 19
    '#####......##.......................###.....::::::::.....###', // 20
    '#############....::.................###......::::::......###', // 21
    '#############....::.................####.......::.......####', // 22
    '#############.......................####................####', // 23
    '#############.......................#####..............#####', // 24
    '#############...............###############..........#######', // 25
    '#############...............#################......#########', // 26
    '#############...............#################......#########', // 27
    '#############...............:::::::##########......#########', // 28
    '#############...............:::::::##########......#########', // 29
    '#############...............:::::::##########......#########', // 30
    '############################################################', // 31
    '############################################################', // 32
    '############################################################', // 33
  ],
  zones: [
    { zone: 'pump', x: 11, y: 2, w: 27, h: 30 },
    { zone: 'core', x: 38, y: 1, w: 21, h: 31 },
  ],
  spawns: { 'from-storage': { x: 6, y: 17, dir: 'e' } },
  objects: [
    // Airlock
    { kind: 'exit', id: 'exit-storage', x: 1, y: 16, w: 2, h: 2, to: 'storage', spawn: 'from-reactor' },
    { kind: 'door', id: 'reactor-storage', x: 3, y: 16, w: 2, h: 2, axis: 'v', zone: 'bay', card: 'card2', crossRoom: true },
    { kind: 'panel', id: 'panel-reactor', x: 7, y: 13, group: 'reactor' },
    { kind: 'bin', id: 'bin-airlock', x: 5, y: 20 },
    { kind: 'hide', id: 'locker-airlock', x: 10, y: 13, style: 'locker' },
    { kind: 'door', id: 'pump-door', x: 11, y: 16, w: 2, h: 2, axis: 'v', zone: null },

    // Pump hall
    { kind: 'terminal', id: 'term-pump', x: 25, y: 4, terminal: 'pump', zone: 'pump' },
    { kind: 'switch', id: 'valve1', x: 16, y: 4, action: 'valve1', zone: null },
    { kind: 'switch', id: 'valve2', x: 34, y: 30, action: 'valve2', zone: null },
    { kind: 'switch', id: 'valve3', x: 35, y: 24, action: 'valve3', zone: null },
    { kind: 'log', id: 'log07', x: 14, y: 29, log: 'log07' },
    { kind: 'machine', id: 'steam-west', x: 13, y: 13, w: 1, h: 1, zone: 'pump', style: 'steam' },
    { kind: 'machine', id: 'steam-east', x: 35, y: 10, w: 1, h: 1, zone: 'pump', style: 'steam' },
    { kind: 'hide', id: 'locker-west', x: 13, y: 8, style: 'locker' },
    { kind: 'hide', id: 'locker-gallery', x: 21, y: 4, style: 'locker' },
    { kind: 'hide', id: 'locker-east', x: 35, y: 4, style: 'locker' },
    { kind: 'hide', id: 'locker-sump', x: 13, y: 25, style: 'locker' },
    { kind: 'hide', id: 'locker-sluice', x: 31, y: 28, style: 'locker' },
    { kind: 'hide', id: 'locker-valve', x: 32, y: 24, style: 'locker' },
    { kind: 'bin', id: 'bin-pump', x: 13, y: 21 },
    { kind: 'debris', id: 'scrap-gallery', x: 18, y: 7, w: 2, h: 1, style: 'scrap' },
    { kind: 'debris', id: 'scrap-sump', x: 23, y: 30, w: 2, h: 1, style: 'scrap' },
    { kind: 'door', id: 'core-door', x: 36, y: 16, w: 2, h: 2, axis: 'v', zone: null },

    // Core
    { kind: 'switch', id: 'reactor-switch', x: 48, y: 3, action: 'reactor', zone: 'core' },
    { kind: 'log', id: 'log08', x: 49, y: 29, log: 'log08' },
    { kind: 'hide', id: 'locker-core-north', x: 41, y: 9, style: 'locker' },
    { kind: 'hide', id: 'locker-core-east', x: 54, y: 9, style: 'locker' },
    { kind: 'hide', id: 'locker-core-south', x: 45, y: 30, style: 'locker' },
  ],
  decor: [
    // Airlock
    { key: 'wallSign', x: 5, y: 11 }, { key: 'wallGauge', x: 5, y: 12 }, { key: 'wallVent', x: 9, y: 11 }, { key: 'clock', x: 6, y: 12 },
    { key: 'bench', x: 6, y: 20 }, { key: 'barrel', x: 10, y: 20 }, { key: 'floorStripe', x: 9, y: 16 }, { key: 'floorStripe', x: 9, y: 17 }, { key: 'floorArrow', x: 8, y: 16 }, { key: 'drain', x: 7, y: 18 },

    // Pump hall: two channels, the big pumps between them
    ...channel(17, 8, 26, [10, 11, 21, 22]),
    ...channel(30, 8, 24, [16, 17]),
    { key: 'pump', x: 21, y: 12 }, { key: 'pump', x: 24, y: 12 }, { key: 'pump', x: 21, y: 19 }, { key: 'pump', x: 24, y: 19 },
    // Gallery rail, open in the middle and at both ends
    ...[21, 22, 23, 26, 27].map((x) => ({ key: 'railing' as const, x, y: 8 })),
    // Rails beside the bridges
    { key: 'railing', x: 29, y: 12 }, { key: 'railing', x: 29, y: 21 }, { key: 'railing', x: 32, y: 12 }, { key: 'railing', x: 32, y: 21 },
    // Pipework
    { key: 'pipeStack', x: 13, y: 14 }, { key: 'pipeStack', x: 13, y: 19 }, { key: 'pipeStack', x: 35, y: 13 }, { key: 'pipeStack', x: 35, y: 19 }, { key: 'pillar', x: 24, y: 16 },
    { key: 'coolantTank', x: 19, y: 25 }, { key: 'coolantTank', x: 26, y: 25 }, { key: 'pump', x: 19, y: 29 }, { key: 'barrel', x: 13, y: 30 }, { key: 'barrel', x: 27, y: 30 },
    { key: 'wallPipes', x: 17, y: 2 }, { key: 'wallGauge', x: 20, y: 3 }, { key: 'wallScreens', x: 23, y: 2 }, { key: 'wallGauge', x: 26, y: 3 }, { key: 'wallPipes', x: 29, y: 2 }, { key: 'wallPipes', x: 32, y: 2 },
    { key: 'wallPipes', x: 13, y: 6 }, { key: 'wallPipes', x: 28, y: 26 }, { key: 'wallGauge', x: 33, y: 27 }, { key: 'wallSign', x: 27, y: 2 },
    { key: 'puddle', x: 15, y: 13 }, { key: 'puddle', x: 22, y: 23 }, { key: 'drain', x: 20, y: 16 }, { key: 'drain', x: 27, y: 17 }, { key: 'floorArrow', x: 33, y: 16 }, { key: 'floorArrow', x: 33, y: 17 }, { key: 'floorStripe', x: 34, y: 15 }, { key: 'floorStripe', x: 34, y: 18 },
    { key: 'papers', x: 15, y: 28 }, { key: 'cables', x: 22, y: 15 }, { key: 'stain', x: 21, y: 17 }, { key: 'stain', x: 32, y: 22 },

    // Core
    { key: 'coreVessel', x: 45, y: 14 },
    { key: 'coolantTank', x: 42, y: 9 }, { key: 'coolantTank', x: 52, y: 9 }, { key: 'coolantTank', x: 42, y: 23 }, { key: 'coolantTank', x: 52, y: 23 },
    { key: 'pillar', x: 41, y: 13 }, { key: 'pillar', x: 41, y: 20 }, { key: 'pillar', x: 54, y: 13 }, { key: 'pillar', x: 54, y: 20 },
    { key: 'cables', x: 43, y: 16 }, { key: 'cables', x: 51, y: 17 }, { key: 'cables', x: 41, y: 16 }, { key: 'cables', x: 53, y: 17 }, { key: 'drain', x: 47, y: 12 }, { key: 'drain', x: 48, y: 21 },
    // Control niche
    { key: 'console', x: 45, y: 3 }, { key: 'deskPc', x: 49, y: 3 }, { key: 'floorStripe', x: 45, y: 7 }, { key: 'floorStripe', x: 47, y: 7 }, { key: 'floorStripe', x: 49, y: 7 },
    // Rails west of the way in, and a trolley under the camera
    { key: 'railing', x: 45, y: 8 }, { key: 'railing', x: 46, y: 8 }, { key: 'trolley', x: 51, y: 8 },
    // Observation niche
    { key: 'glassWall', x: 45, y: 27 }, { key: 'glassWall', x: 46, y: 27 }, { key: 'glassWall', x: 49, y: 27 }, { key: 'glassWall', x: 50, y: 27 },
    { key: 'bench', x: 46, y: 30 }, { key: 'chair', x: 46, y: 28 }, { key: 'papers', x: 48, y: 28 }, { key: 'plant', x: 50, y: 30 },
  ],
  drones: [
    // West strip and middle, over both pairs of bridges. Too hard of hearing to notice the airlock door through the wall.
    { id: 'orderly-pump-1', type: 'orderly', zone: 'pump', route: [[19, 10], [28, 10], [28, 22], [15, 22], [15, 10]] },
    // The near end of the gallery, then the east strip past the core door, turning back short of the third valve. It
    // starts at the gallery end because that is where it wakes when the reactor does, with the player at the core door.
    { id: 'orderly-pump-2', type: 'orderly', zone: 'pump', pause: 0.3, route: [[28, 6], [33, 6], [33, 19]], pingPong: true },
    // Round the four big pumps and through the sump, day or night, out of earshot of the airlock door.
    { id: 'porter-pump', type: 'porter', zone: 'pump', route: [[15, 28], [23, 28], [23, 23], [27, 23], [27, 11], [20, 11], [20, 23], [22, 23], [22, 28]] },
    // Close round the vessel, so that it does not hear the core door either.
    { id: 'porter-core', type: 'porter', zone: 'core', pause: 0.2, route: [[54, 17], [52, 21], [48, 23], [44, 21], [43, 17], [44, 12], [48, 10], [52, 12]] },
  ],
  // Each hangs over something solid, so nobody can stand right under it.
  cameras: [
    // The way to the terminal, not the terminal.
    { id: 'cam-pump', x: 21, y: 3, zone: 'pump', angle: 110, sweep: 90, period: 9 },
    // The west approach to the reactor switch, where the only cover is the turning shadow. It never sees the door, the
    // pocket behind the north-west tank (the place to stand and watch) or the switch itself.
    { id: 'cam-core', x: 51, y: 7, zone: 'core', angle: 150, sweep: 20, period: 9 },
  ],
  lights: [
    { x: 7, y: 16, r: 5, zone: null, tint: 'cold', power: 0.45 },
    { x: 15, y: 16, r: 5, zone: 'pump', tint: 'cold' },
    { x: 20, y: 9, r: 5, zone: 'pump', tint: 'teal' },
    { x: 26, y: 6, r: 6, zone: 'pump', tint: 'white' },
    { x: 28, y: 16, r: 6, zone: 'pump', tint: 'cold' },
    { x: 34, y: 11, r: 5, zone: 'pump', tint: 'cold' },
    { x: 33, y: 20, r: 5, zone: 'pump', tint: 'cold', flicker: true },
    { x: 22, y: 23, r: 6, zone: 'pump', tint: 'teal' },
    { x: 15, y: 28, r: 5, zone: 'pump', tint: 'cold' },
    { x: 30, y: 29, r: 4, zone: 'pump', tint: 'cold', power: 0.8 },
    // The bands turn the way the player walks, a little faster, so a careless walk is overtaken by the light.
    { x: 48, y: 17, r: 13, zone: 'core', tint: 'white', power: 0.85, rotor: { blades: 3, speed: 0.8 } },
    { x: 48, y: 5, r: 4, zone: 'core', tint: 'teal', power: 0.7 },
    { x: 47, y: 29, r: 4, zone: 'core', tint: 'cold', power: 0.7 },
  ],
};
