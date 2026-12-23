export const FIXED_DT = 1 / 60;
export const TICK_MS = 1000 * FIXED_DT;
export const MAX_FRAME_DT = 0.1;
export const PLAYER_CAR_ID = 'player';
/** The countdown begins with hands that put the cars on the grid one by one. */
export const PLACING_TICKS = 132;
/** Then they wind the cars up: 3, 2, 1. */
export const WINDING_TICKS = 180;
export const COUNTDOWN_TICKS = PLACING_TICKS + WINDING_TICKS;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface InputCommand {
  tick: number;
  /** -1 = reverse/brake, 0 = neutral, 1 = throttle */
  throttle: number;
  /** -1 = left, 0 = straight, 1 = right */
  steer: number;
  drift: boolean;
  useItem: boolean;
}

/** What steers a car: the same for a player, a bot and later a remote player. */
export type CarInput = Pick<InputCommand, 'throttle' | 'steer' | 'drift'>;

export interface CarSnapshot {
  id: string;
  position: Vec3;
  yaw: number;
  /** Unit vector pointing out of the roof: the car leans with the road. */
  up: Vec3;
  speed: number;
  steer: number;
  isDrifting: boolean;
  isGrounded: boolean;
  /** A hand carries the car to the grid or back to the road it fell off. */
  isHeld: boolean;
  /** Speed change from hitting a wall or a car in this tick [m/s], 0 without a hit. */
  impact: number;
  /** Bitmask of detached visual parts for future damage sync */
  damageMask: number;
  /** Centreline distance past the start line [m], negative on the grid. */
  progress: number;
  /** Distance from the centreline [m], positive to the right of it. */
  lateral: number;
  /** 1 for the leader; finished cars stay in the order they finished in. */
  place: number;
  /** Completed laps [ms]; the car has finished once it has race.totalLaps of them. */
  lapTimesMs: readonly number[];
  isWrongWay: boolean;
}

export interface RaceSnapshot {
  totalLaps: number;
  /** Ticks left until GO, 0 once the race is running. */
  countdownTicks: number;
  /** Time since GO [ms]. */
  timeMs: number;
}

export interface WorldSnapshot {
  tick: number;
  race: RaceSnapshot;
  cars: readonly CarSnapshot[];
}
