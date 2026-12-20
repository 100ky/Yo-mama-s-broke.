export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.1;
export const PLAYER_CAR_ID = 'player';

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

export interface CarSnapshot {
  id: string;
  position: Vec3;
  yaw: number;
  speed: number;
  steer: number;
  isDrifting: boolean;
  isGrounded: boolean;
  /** Bitmask of detached visual parts for future damage sync */
  damageMask: number;
}

export interface WorldSnapshot {
  tick: number;
  cars: readonly CarSnapshot[];
}
