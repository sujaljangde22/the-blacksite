// Shared data contracts. No Phaser in this folder.

export const TILE = 16;
export const VIEW_W = 480;
export const VIEW_H = 270;

export interface Vec { x: number; y: number }
export type Dir = 'n' | 'e' | 's' | 'w';

export type RoomId = 'lab' | 'storage' | 'security' | 'reactor' | 'lift';
export type ZoneId = 'ward' | 'test' | 'bay' | 'cold' | 'check' | 'control' | 'pump' | 'core' | 'lobby';

/** Things carried. Bolts are a count and codes are derived from logs, so neither is listed here. */
export type ItemId = 'card1' | 'card2' | 'wedge' | 'fuse';

export type Flag =
  | 'crane' | 'laser' | 'linked' | 'hatch'
  | 'valve1' | 'valve2' | 'valve3' | 'primed'
  | 'restarted' | 'liftCalled' | 'liftHere';

export type TerminalId = 'laser' | 'grid' | 'pump';

// ---------------------------------------------------------------- room data

/** All x, y, w, h in room data are whole TILES. x,y is the top-left tile of the footprint. */
interface Placed { id: string; x: number; y: number }
interface Sized extends Placed { w: number; h: number }

/**
 * Door in a wall. The footprint covers every wall tile it pierces; those tiles must be '#' in the grid.
 * axis 'h': the wall runs left-right and you walk north-south. w = 2, h = wall thickness (3 or more).
 * axis 'v': the wall runs up-down and you walk east-west. w = wall thickness, h = 2.
 */
export interface DoorObj extends Sized {
  kind: 'door';
  axis: 'h' | 'v';
  /** Zone whose power it needs. null = manual door: always works, slow and loud, stays as left. */
  zone: ZoneId | null;
  card?: ItemId;
  /** Id of the log that contains the code. Only checked from outside (see `keypadSide`). */
  code?: string;
  keypadSide?: Dir;
  /** Set on doors that lead to another room; the wedge cannot be used on them. */
  crossRoom?: boolean;
}
export interface PanelObj extends Placed { kind: 'panel'; group: 'lab' | 'storage' | 'security' | 'reactor' | 'lift' }
export interface TerminalObj extends Placed { kind: 'terminal'; terminal: TerminalId; zone: ZoneId }
/** One-use controls. 'valve*' need no power. */
export interface SwitchObj extends Placed {
  kind: 'switch';
  action: 'crane' | 'valve1' | 'valve2' | 'valve3' | 'reactor' | 'liftCall';
  zone: ZoneId | null;
}
/** Runs for a few seconds in a lit zone, making noise that draws drones. Reusable. */
export interface MachineObj extends Sized { kind: 'machine'; zone: ZoneId; style: 'centrifuge' | 'conveyor' | 'printer' | 'steam' }
export interface PickupObj extends Placed { kind: 'pickup'; item: ItemId | 'bolts' }
/** Refills bolts to the maximum, any number of times. */
export interface BinObj extends Placed { kind: 'bin' }
export interface LogObj extends Placed { kind: 'log'; log: string }
/** Hiding place. Solid. Locker is 1x1 (sprite is two tiles tall), gurney is 2x1. The player stands beside it to use it. */
export interface HideObj extends Placed { kind: 'hide'; style: 'locker' | 'gurney' }
/** Wall duct, 1x1 on a face tile or floor. Crawl to the paired duct. Usable only while fanZone is off (null = always). */
export interface DuctObj extends Placed { kind: 'duct'; to: { room: RoomId; duct: string }; fanZone: ZoneId | null; face: Dir }
/** Blocks movement (not sight) while its zone is on and flag 'laser' is not set. Footprint is floor. */
export interface LaserObj extends Sized { kind: 'laser'; axis: 'h' | 'v'; zone: ZoneId }
/** A wall section that swings open when every listed zone is off. Footprint is '#'. Always opens from `insideDir` side. */
export interface MaglockObj extends Sized { kind: 'maglock'; axis: 'h' | 'v'; zones: ZoneId[]; insideDir: Dir }
/** Solid until flag 'crane'. Footprint is floor. */
export interface ContainerObj extends Sized { kind: 'container' }
/** One-way until flag 'hatch' is set by using it from Security. Leads to the paired hatch. */
export interface HatchObj extends Placed { kind: 'hatch'; to: { room: RoomId; spawn: string } }
/** Noisy floor. Not solid. */
export interface DebrisObj extends Sized { kind: 'debris'; style: 'glass' | 'scrap' | 'ice' }
/** Lift doors: 4 wide, 3 tall, in a wall. Opens on flag 'liftHere'. */
export interface LiftObj extends Sized { kind: 'lift' }
/** Walking into it changes room. Footprint is floor, directly behind a door. */
export interface ExitObj extends Sized { kind: 'exit'; to: RoomId; spawn: string }

export type RoomObject =
  | DoorObj | PanelObj | TerminalObj | SwitchObj | MachineObj | PickupObj | BinObj | LogObj | HideObj
  | DuctObj | LaserObj | MaglockObj | ContainerObj | HatchObj | DebrisObj | LiftObj | ExitObj;

export interface DecorPlace { key: DecorKey; x: number; y: number; flip?: boolean }

export interface DroneDef {
  id: string;
  type: 'orderly' | 'porter';
  /** Orderlies belong to a zone and sleep while it is off. For porters it is only the zone whose alarm they answer. */
  zone: ZoneId;
  /** Waypoints in tiles (tile centres are used). Closed loop, or back and forth when `pingPong`. */
  route: [number, number][];
  pingPong?: boolean;
  /** Seconds waited at each waypoint. Default 0.6. */
  pause?: number;
  /** Exists only after the reactor restart. */
  escapeOnly?: boolean;
}
/** Wall camera on a face tile or wall edge. Angles in degrees, 0 = east, 90 = south. */
export interface CameraDef { id: string; x: number; y: number; zone: ZoneId; angle: number; sweep: number; period: number }

/** Light fixture. Radius in tiles. zone null = emergency light, always on and dim. */
export interface LightDef {
  x: number; y: number; r: number;
  zone: ZoneId | null;
  tint: 'cold' | 'white' | 'warm' | 'red' | 'teal';
  /** 0..1, default 1 */
  power?: number;
  flicker?: boolean;
  /** Rotating shield: `blades` wedges of shadow turning at `speed` radians per second. */
  rotor?: { blades: number; speed: number };
}
export interface SpawnDef { x: number; y: number; dir: Dir }
export interface ZoneRect { zone: ZoneId; x: number; y: number; w: number; h: number }

export interface RoomDef {
  id: RoomId;
  name: string;
  /**
   * Equal-length rows. '#' wall, ' ' solid nothing (drawn black).
   * Floors: '.' standard, '_' smooth clinic tile, ':' metal grating, ',' worn concrete, '~' frosted.
   * A wall tile with floor directly south of it is drawn as a front face, and so is the one above it,
   * so a wall that runs left-right with floor on both sides must be at least 3 tiles thick.
   */
  grid: string[];
  /** First match wins. Floor outside every rect is unzoned: dim emergency light, never powered. */
  zones: ZoneRect[];
  spawns: Record<string, SpawnDef>;
  objects: RoomObject[];
  decor: DecorPlace[];
  drones: DroneDef[];
  cameras: CameraDef[];
  lights: LightDef[];
}

// ---------------------------------------------------------------- decor catalogue

export interface DecorDef {
  /** Footprint in tiles. */
  w: number; h: number;
  /** Blocks walking. */
  solid: boolean;
  /** Blocks sight and light. */
  opaque: boolean;
  /** 'floor' = flat on the ground, 'stand' = upright, sorted by its base, 'wall' = hangs on a wall face, 'over' = always above actors. */
  layer: 'floor' | 'stand' | 'wall' | 'over';
}
const d = (w: number, h: number, solid: boolean, opaque: boolean, layer: DecorDef['layer']): DecorDef => ({ w, h, solid, opaque, layer });
export const DECOR = {
  // Laboratory
  bed: d(1, 2, true, false, 'stand'), curtain: d(1, 2, true, true, 'stand'), curtainRail: d(3, 1, true, true, 'stand'),
  ivStand: d(1, 1, true, false, 'stand'), monitorCart: d(1, 1, true, false, 'stand'), sink: d(2, 1, true, false, 'stand'),
  cabinet: d(2, 1, true, true, 'stand'), labBench: d(3, 1, true, false, 'stand'), tank: d(2, 2, true, true, 'stand'),
  wheelchair: d(1, 1, true, false, 'stand'), fallenLight: d(2, 1, false, false, 'floor'),
  // Offices, shared
  desk: d(2, 1, true, false, 'stand'), deskPc: d(2, 1, true, false, 'stand'), chair: d(1, 1, false, false, 'stand'),
  fileCabinet: d(1, 1, true, true, 'stand'), bookshelf: d(2, 1, true, true, 'stand'), plant: d(1, 1, true, false, 'stand'),
  papers: d(1, 1, false, false, 'floor'), stain: d(2, 2, false, false, 'floor'), cables: d(2, 1, false, false, 'floor'),
  puddle: d(2, 1, false, false, 'floor'), floorArrow: d(1, 1, false, false, 'floor'), floorStripe: d(2, 1, false, false, 'floor'), drain: d(1, 1, false, false, 'floor'),
  // Storage
  shelf: d(4, 1, true, true, 'stand'), crate: d(1, 1, true, false, 'stand'), crateStack: d(2, 2, true, true, 'stand'),
  pallet: d(2, 2, true, false, 'stand'), forklift: d(2, 2, true, false, 'stand'), barrel: d(1, 1, true, false, 'stand'),
  chain: d(1, 2, false, false, 'over'), freezer: d(2, 1, true, true, 'stand'), icePile: d(2, 1, false, false, 'floor'), craneRail: d(4, 1, false, false, 'over'),
  // Security
  console: d(3, 1, true, false, 'stand'), serverRack: d(1, 1, true, true, 'stand'), glassWall: d(1, 1, true, false, 'stand'),
  cage: d(1, 1, true, false, 'stand'), turnstile: d(1, 1, true, false, 'stand'), gunLocker: d(2, 1, true, true, 'stand'),
  // Reactor
  pump: d(3, 2, true, true, 'stand'), coolantTank: d(2, 2, true, true, 'stand'), railing: d(1, 1, true, false, 'stand'),
  coolantChannel: d(1, 1, true, false, 'floor'), pipeStack: d(1, 2, true, true, 'stand'), coreVessel: d(6, 6, true, true, 'stand'),
  // Lift lobby
  pillar: d(1, 1, true, true, 'stand'), bench: d(2, 1, true, false, 'stand'), trolley: d(2, 1, true, false, 'stand'),
  // On wall faces
  wallScreens: d(3, 2, false, false, 'wall'), wallPipes: d(3, 2, false, false, 'wall'), wallVent: d(1, 1, false, false, 'wall'),
  wallSign: d(2, 1, false, false, 'wall'), poster: d(1, 1, false, false, 'wall'), clock: d(1, 1, false, false, 'wall'),
  wallGauge: d(1, 1, false, false, 'wall'), wallCable: d(2, 2, false, false, 'wall'), window: d(3, 2, false, false, 'wall'), fuseBox: d(1, 1, false, false, 'wall'),
} satisfies Record<string, DecorDef>;
export type DecorKey = keyof typeof DECOR;

// ---------------------------------------------------------------- saved state

export interface EscapeState {
  /** Seconds left. */
  remaining: number;
  /** Panels already used for a blackout. */
  usedPanels: string[];
}
export interface GameState {
  version: 1;
  room: RoomId;
  /** Checkpoint position in pixels (feet). */
  at: Vec & { dir: Dir };
  zones: Record<ZoneId, boolean>;
  items: ItemId[];
  bolts: number;
  wedgedDoor: string | null;
  /** Manual doors left open. */
  openDoors: string[];
  flags: Flag[];
  logs: string[];
  /** Ids of pickups already taken. */
  taken: string[];
  /** Quarter turns applied to each tile, by terminal. */
  boards: Partial<Record<TerminalId, number[]>>;
  visited: RoomId[];
  escape: EscapeState | null;
  stats: { time: number; spotted: number; caught: number };
}

// ---------------------------------------------------------------- live simulation, read by the views

export type MoveMode = 'idle' | 'sneak' | 'walk' | 'run';
/** x,y is the middle of the feet, in pixels. */
export interface PlayerSim {
  x: number; y: number;
  dir: Dir;
  move: MoveMode;
  /** Set while a one-off animation plays. */
  act: 'use' | 'throw' | 'caught' | 'crawl' | null;
  /** Id of the hiding place occupied, or null. */
  hiddenIn: string | null;
  /** 0..1 how brightly lit the player is, and whether that counts as standing in light. */
  light: number;
  lit: boolean;
  /** Radius in pixels of the last footstep, for the HUD. Fades to 0. */
  noise: number;
  /** Set while holding the throw button: where the bolt would land. */
  aim: Vec | null;
}
export type DroneMood = 'patrol' | 'suspicious' | 'search' | 'chase' | 'return';
export interface DroneSim {
  id: string;
  type: 'orderly' | 'porter';
  /** Ground position in pixels. The body is drawn hovering above it. */
  x: number; y: number;
  /** Radians, 0 = east, clockwise. */
  facing: number;
  mood: DroneMood;
  /** 0..1 */
  awareness: number;
  /** 0 = landed and off, 1 = fully up. Between while waking or landing. */
  awake: number;
  speed: number;
  /** Closed polygon in pixels [x0,y0,x1,y1...]; everything inside sees a LIT player. Empty while asleep. */
  cone: number[];
  /** Same, for a player in shadow. Always inside `cone`. */
  coneDark: number[];
}
export interface CameraSim { id: string; x: number; y: number; facing: number; on: boolean; seeing: boolean; awareness: number; cone: number[]; coneDark: number[] }
export interface BoltSim { x: number; y: number; z: number; spin: number }

/** Live state of any room object, for drawing. */
export interface ObjState {
  /** 0 closed .. 1 open. Doors, lift, maglock, container (1 = lifted away), locker door. */
  open: number;
  /** Its zone is on, or it needs no power. */
  powered: boolean;
  /** Working now: machine running, laser beams on, fan spinning, terminal unsolved and lit. */
  active: boolean;
  /** Finished or taken: pickup gone, log read, switch thrown, terminal solved. */
  used: boolean;
  /** Door the player cannot open yet for lack of a card or code. */
  locked: boolean;
  /** Player is inside (hiding place), or the wedge is in this door. */
  occupied: boolean;
  /** This is the thing E would act on. */
  focus: boolean;
}

// ---------------------------------------------------------------- events, drained once per frame

export type GameEvent =
  | { type: 'noise'; x: number; y: number; r: number; source: 'step' | 'debris' | 'bolt' | 'door' | 'machine' | 'valve' | 'crane' }
  | { type: 'step'; move: MoveMode; floor: string }
  | { type: 'mood'; id: string; mood: DroneMood; x: number; y: number }
  | { type: 'cameraSpotted'; id: string; x: number; y: number }
  | { type: 'droneWake' | 'droneLand'; id: string; x: number; y: number }
  | { type: 'alarm'; on: boolean; zone: ZoneId }
  | { type: 'door'; id: string; open: boolean; manual: boolean }
  | { type: 'denied'; id: string; text: string }
  | { type: 'zone'; zone: ZoneId; on: boolean }
  | { type: 'pickup'; item: ItemId | 'bolts'; text: string }
  | { type: 'hide'; id: string; entered: boolean }
  | { type: 'duct'; id: string }
  | { type: 'wedge'; id: string }
  | { type: 'throw' } | { type: 'boltLand'; x: number; y: number }
  | { type: 'machine'; id: string; on: boolean }
  | { type: 'switch'; id: string; action: SwitchObj['action'] }
  | { type: 'flag'; flag: Flag }
  | { type: 'checkpoint' }
  | { type: 'open'; overlay: 'panel' | 'terminal' | 'keypad' | 'log'; id: string }
  | { type: 'caught'; by: string; zone: string }
  | { type: 'room'; to: RoomId; spawn: string }
  | { type: 'timeUp' } | { type: 'liftOpen' } | { type: 'enterLift' };
