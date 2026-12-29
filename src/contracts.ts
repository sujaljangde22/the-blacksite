// How the parts of the game talk to each other. Implementations live in the folders named beside each interface.
import type {
  BoltSim, CameraSim, DroneMood, DroneSim, GameState, ItemId, MoveMode, ObjState, PlayerSim, RoomDef, RoomId, TerminalId, Vec, ZoneId,
} from './core/types';
import type { SightGrid } from './core/sight';
import type { Board } from './core/circuit';
import type { Settings } from './core/settings';

// ------------------------------------------------------------ depth order inside the game scene
export const DEPTH = {
  floor: 0, floorDecor: 2, wallFace: 4, wallDecor: 5, contactShadow: 6,
  /** Upright things and actors use stand + the y pixel of their base. */
  stand: 10,
  wallTop: 2000, over: 2100, fx: 3000,
} as const;

// ------------------------------------------------------------ world views (entities/, render/)
/** entities/RoomView.ts: `new RoomView(scene, room)`. Floors, walls, decor and every room object. */
export interface RoomFrame {
  time: number; dt: number;
  zones: Record<ZoneId, boolean>;
  obj(id: string): ObjState;
}
export interface RoomViewApi { update(f: RoomFrame): void; destroy(): void }

/** entities/actors.ts: `new ActorsView(scene, room)`. The player, drones, cameras and thrown bolts. */
export interface ActorsFrame {
  time: number; dt: number;
  player: PlayerSim; drones: DroneSim[]; cameras: CameraSim[]; bolts: BoltSim[];
}
export interface ActorsViewApi { update(f: ActorsFrame): void; destroy(): void }

/** render/LightView.ts: `new LightView(scene, room)`. Lights, shadows, detection cones, palette lock. */
export interface LightFrame {
  time: number; dt: number;
  zones: Record<ZoneId, boolean>;
  /** Seconds since each zone last switched, so fixtures can come on one by one. */
  since: Record<ZoneId, number>;
  grid: SightGrid;
  /** Changes when a door opens or closes, so cached light shapes can be rebuilt. */
  gridVersion: number;
  player: PlayerSim; drones: DroneSim[]; cameras: CameraSim[];
  alarm: ZoneId | null;
  /** The timed escape is running: quarantine beacons turn. */
  escape: boolean;
  /** 0..1 slow story pulse; lights breathe with it. */
  pulse: number;
}
export interface LightViewApi { update(f: LightFrame): void; destroy(): void }

/** render/Fx.ts: `new Fx(scene, room, settings)`. Particles, noise rings, shake, room wipe. */
export interface FxApi {
  update(time: number, dt: number, player: PlayerSim, zones: Record<ZoneId, boolean>): void;
  noiseRing(x: number, y: number, r: number, strong: boolean): void;
  sparks(x: number, y: number): void;
  dust(x: number, y: number, amount: number): void;
  steam(x: number, y: number): void;
  moodMark(x: number, y: number, mood: DroneMood): void;
  shake(strength: number, ms: number): void;
  /** Mechanical shutter closing over the picture, and opening again. */
  shutter(close: boolean, ms: number): Promise<void>;
  destroy(): void;
}

// ------------------------------------------------------------ sound (audio/Audio.ts: `new Audio()`)
export type SfxId =
  | 'step' | 'stepRun' | 'stepGrate' | 'debris' | 'throw' | 'boltLand'
  | 'door' | 'doorClose' | 'doorManual' | 'denied' | 'unlock'
  | 'panelOpen' | 'feedOn' | 'feedOff' | 'zoneUp' | 'zoneDown' | 'blackout'
  | 'droneWake' | 'droneLand' | 'moodSuspicious' | 'moodSearch' | 'moodChase' | 'moodReturn' | 'camera' | 'caught'
  | 'pickup' | 'card' | 'log' | 'tileTurn' | 'circuitDone' | 'key' | 'keyGood' | 'keyBad' | 'laserOff'
  | 'crane' | 'machine' | 'hideIn' | 'hideOut' | 'duct' | 'valve' | 'primed' | 'reactorStart' | 'liftCall' | 'liftHere'
  | 'checkpoint' | 'shutter' | 'uiMove' | 'uiSelect' | 'uiBack' | 'uiOpen' | 'uiClose' | 'ending' | 'rumble';
export interface DroneVoice { id: string; type: 'orderly' | 'porter'; mood: DroneMood; awake: number; /** 0 far .. 1 beside you */ near: number; /** -1 left .. 1 right */ pan: number }
export interface AudioApi {
  /** Call from the first key press or click. Safe to call again. */
  unlock(): void;
  volumes(v: { master: number; music: number; effects: number }): void;
  play(id: SfxId, o?: { gain?: number; pan?: number; rate?: number }): void;
  music(track: 'title' | 'game' | 'escape' | 'surface' | 'blackout' | 'none'): void;
  mood(m: 'calm' | 'suspicion' | 'chase'): void;
  /** 0 dark and silent .. 1 standing in a lit, humming zone. */
  hum(level: number): void;
  /** Every frame. Voices not in the list fade out. */
  drones(list: DroneVoice[]): void;
  alarm(on: boolean): void;
  /** Muffles everything while paused. */
  paused(on: boolean): void;
  /** 0..1, the slow story pulse as the hum and music are playing it now. */
  readonly pulse: number;
}

// ------------------------------------------------------------ interface (scenes/, ui/)
export interface HudView {
  lit: boolean; light: number; noise: number; move: MoveMode; hidden: boolean;
  bolts: number; items: ItemId[]; wedgePlaced: boolean;
  objective: string;
  prompt: { text: string; /** screen pixels */ x: number; y: number; ok: boolean } | null;
  mood: DroneMood; awareness: number; alarm: boolean;
  /** Seconds, only during the escape. */
  timer: number | null;
  /** Seconds until the lift arrives, once called. */
  lift: number | null;
}
export interface PanelZone { id: ZoneId; room: RoomId; name: string; on: boolean; /** e.g. "1 Orderly, 2 cameras", or "" */ wakes: string; /** Doors out of this room it runs, e.g. "Storage door", or "" */ runs: string; here: boolean }
export interface PanelView {
  id: string; title: string;
  /** route: move feeds. blackout: escape mode, pick one zone once. dead: grid not linked. spent: blackout already used. */
  mode: 'route' | 'blackout' | 'dead' | 'spent';
  feeds: number; used: number;
  zones: PanelZone[];
  /** Name of the zone that goes dark if one more is lit. Null while there is a spare feed. */
  sheds: string | null;
  /** Only in the lift lobby once the lift is here and enough logs are read. */
  canShutDown: boolean;
}
/** Implemented by the game scene; in the registry as 'ui'. */
export interface UiGame {
  readonly state: GameState;
  hud(): HudView;
  panel(id: string): PanelView;
  /** Switch a zone. In route mode with every feed in use, turning one on takes the feed from the zone lit longest ago. */
  toggleZone(panelId: string, zone: ZoneId): boolean;
  shutDown(): void;
  terminal(objId: string): { terminal: TerminalId; title: string; board: Board; turns: number[]; solved: boolean };
  turnTile(objId: string, index: number): void;
  keypad(doorId: string): { title: string; code: string; known: boolean };
  tryCode(doorId: string, code: string): boolean;
  map(): { room: RoomId; name: string; visited: boolean; here: boolean; zones: { id: ZoneId; name: string; on: boolean }[] }[];
  /** Overlay scenes call this instead of stopping themselves. */
  closeOverlay(): void;
  restartCheckpoint(): void;
}
export interface SaveSummary { room: RoomId; time: number; logs: number }
/** Implemented in main.ts; in the registry as 'app'. */
export interface AppApi {
  readonly settings: Settings;
  readonly audio: AudioApi;
  saveSettings(): void;
  save(): SaveSummary | null;
  newGame(): void;
  continueGame(): void;
  toTitle(): void;
  setFullscreen(on: boolean): void;
}

/** Scene keys and the data each one is launched with. */
export interface SceneData {
  title: undefined;
  /** `back`: scene to resume when closed. */
  settings: { back: 'title' | 'pause' };
  hud: undefined;
  panel: { id: string };
  terminal: { id: string };
  keypad: { id: string };
  /** Opens on the logs tab with this log showing when `log` is set. */
  wrist: { log?: string };
  pause: undefined;
  /** Where on the screen the player wakes. */
  intro: { x: number; y: number };
  caught: { by: string; zone: string };
  gameover: undefined;
  ending: { ending: 'surface' | 'blackout'; time: number; spotted: number; caught: number; logs: number };
}
export type RoomContent = Record<RoomId, RoomDef>;
export type { Vec };
