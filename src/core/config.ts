// Every tuning number for play, in one place. Distances in pixels, times in seconds.
import { TILE } from './types';

export const PLAYER = {
  sneak: 40, walk: 70, run: 110,
  accel: 900,
  /** Feet box used for collision. */
  halfW: 5, halfH: 3,
  reach: 22,
  maxBolts: 3,
} as const;

export const NOISE = {
  /** Footsteps are for dark, silent zones and halve in lit, humming ones. Nothing hides the rest. */
  walk: 2 * TILE, run: 5 * TILE,
  debris: 5 * TILE, bolt: 6 * TILE, manualDoor: 5 * TILE,
  machine: 11 * TILE, valve: 9 * TILE, crane: 30 * TILE,
} as const;

export const ORDERLY = { patrol: 44, look: 58, chase: 100, fov: 70, lit: 7 * TILE, dark: 3 * TILE, hearing: 1, turn: 3.4, reserve: 6 } as const;
/** A porter carries its own lamp, so shadow gives no extra cover inside its narrow beam. */
export const PORTER = { patrol: 30, look: 42, chase: 88, fov: 38, lit: 6 * TILE, dark: 5 * TILE, hearing: 1.6, turn: 2.6, reserve: 0 } as const;
export const CAMERA = { fov: 44, lit: 8 * TILE, dark: 3 * TILE } as const;

/** Freezing fog, in this zone while it is powered. Everyone inside sees this much of their usual distance. */
export const FOG = { zone: 'cold', sight: 0.5 } as const;

export const SENSE = {
  /** Seconds to fill awareness from 0 to 1 at point-blank and at the edge of sight. */
  fillNear: 0.38, fillFar: 1.7,
  still: 0.55, sneak: 0.7, walk: 1, run: 1.35,
  suspiciousAt: 0.35, decay: 0.28,
  search: 6, alarm: 12, catchDist: 13,
  relaxed: 0.6,
  litAt: 0.34,
} as const;

export const DOOR = { autoClose: 3, manualTime: 0.8, poweredTime: 0.22 } as const;
export const POWER = { wake: 3, land: 1, blackout: 10 } as const;
export const ESCAPE = { time: 125, relaxedExtra: 60, minAtCheckpoint: 60, liftTime: 20 } as const;
export const LOGS_FOR_BLACKOUT = 8;
