import { createPrng, type Prng } from './prng';
import { offsetFromCentre, type Track } from './track';
import type { CarInput, CarSnapshot, WorldSnapshot } from './types';

export interface BotSkill {
  /** Speed the bot holds while the rival is level with it [m/s]. */
  pace: number;
  /** Where on the road it likes to be [m to the right of the centreline]. */
  lane: number;
}

const STEER_GAIN = 3;
/** The steering target lies this far ahead [m]. */
const AIM_DISTANCE = 10;
/** Direction error that is worth a drift [rad]. */
const DRIFT_ERROR = 0.35;
/** Throttle that only makes up for the drag. */
const HOLD_THROTTLE = 0.25;

/**
 * Bots keep the race close: they hurry behind the rival and wait in front of it,
 * the more the further away they are [m/s per metre].
 */
const HURRY_PER_METRE = 0.17;
const HURRY_LIMIT = 5;
const WAIT_PER_METRE = 0.28;
const WAIT_LIMIT = 10;
const COOL_DOWN_PACE = 17;

/** Slower cars might fall short, so nobody dawdles this close to a jump [m]. */
const RUN_UP = 45;
const JUMP_PACE = 24;

/** Sideways room two cars need to pass each other [m]. */
const PASSING_ROOM = 2.3;
/** Room between a passing car and the wall [m]. */
const WALL_ROOM = 1.3;
/** How fast a bot changes lanes [m per tick]. */
const LANE_STEP = 0.07;

/** A bot this slow for this long backs away from whatever it leans on. */
const STUCK_SPEED = 1.5;
const STUCK_TICKS = 40;
const REVERSE_TICKS = 40;

const clamp = (value: number, limit: number) =>
  Math.max(-limit, Math.min(limit, value));

/** Drives one car. It only sees snapshots and only produces inputs, as a player. */
export class BotController {
  private readonly track: Track;
  private readonly skill: BotSkill;
  private readonly prng: Prng;
  private readonly index: number;
  private readonly rivalIndex: number;
  /** Where the road breaks off, as distances from the start line [m]. */
  private readonly edges: readonly number[];
  private lane = 0;
  private laneMood = 0;
  private paceMood = 0;
  private moodTicks = 0;
  private stuckTicks = 0;
  private reverseTicks = 0;

  /** `index` is the driven car, `rivalIndex` the one to race with. */
  constructor(
    track: Track,
    skill: BotSkill,
    seed: number,
    index: number,
    rivalIndex: number,
  ) {
    this.track = track;
    this.skill = skill;
    this.prng = createPrng(seed);
    this.index = index;
    this.rivalIndex = rivalIndex;
    this.edges = track.samples.flatMap(({ hasRoad }, i, { length }) =>
      !hasRoad && track.samples[(i + length - 1) % length].hasRoad
        ? [i * track.spacing]
        : [],
    );
  }

  /** Call once per tick. */
  drive({ race, cars }: WorldSnapshot): CarInput {
    const car = cars[this.index];
    if (race.countdownTicks > 0 || car.isHeld) {
      this.lane = car.lateral;
      this.stuckTicks = 0;
      return { throttle: 0, steer: 0, drift: false };
    }
    this.changeMood();

    const { samples, spacing } = this.track;
    const aimAt = this.wrap(car.progress + AIM_DISTANCE);
    const sample = samples[Math.floor(aimAt / spacing) % samples.length];

    let pace = this.skill.pace + this.paceMood;
    if (car.lapTimesMs.length >= race.totalLaps) {
      pace = COOL_DOWN_PACE;
    } else {
      const gap = cars[this.rivalIndex].progress - car.progress;
      pace +=
        gap > 0
          ? Math.min(gap * HURRY_PER_METRE, HURRY_LIMIT)
          : Math.max(gap * WAIT_PER_METRE, -WAIT_LIMIT);
    }

    // Tight bends leave less room for a favourite side of the road
    let lane =
      (this.skill.lane + this.laneMood) / (1 + Math.abs(sample.curvature) * 10);
    const blocker = this.findBlocker(cars, car, lane);
    if (blocker) {
      lane = this.passingLane(blocker, car);
      const isSqueezed =
        Math.abs(blocker.lateral - car.lateral) < PASSING_ROOM * 0.75 &&
        this.wrap(blocker.progress - car.progress) < 4;
      if (isSqueezed) pace = Math.min(pace, blocker.speed);
    }
    const isJumping = this.edges.some(
      (edge) => this.wrap(edge - car.progress) < RUN_UP,
    );
    if (isJumping) pace = Math.max(pace, JUMP_PACE);
    this.lane += clamp(lane - this.lane, LANE_STEP);

    const target = offsetFromCentre(sample, this.lane);
    const turn =
      Math.atan2(car.position.x - target.x, car.position.z - target.z) -
      car.yaw;
    const error = Math.atan2(Math.sin(turn), Math.cos(turn));
    const steer = clamp(-error * STEER_GAIN, 1);

    if (this.isBackingAway(car)) {
      return { throttle: -1, steer: -steer, drift: false };
    }
    return {
      throttle: Math.max(0, Math.min(1, pace - car.speed + HOLD_THROTTLE)),
      steer,
      drift: Math.abs(error) > DRIFT_ERROR,
    };
  }

  /** Every few seconds the bot shifts its line and speed a little. */
  private changeMood(): void {
    this.moodTicks -= 1;
    if (this.moodTicks > 0) return;
    this.moodTicks = this.prng.range(90, 240);
    this.laneMood = this.prng.range(-1.2, 1.2);
    this.paceMood = this.prng.range(-0.7, 0.7);
  }

  private wrap(distance: number): number {
    const { length } = this.track;
    return ((distance % length) + length) % length;
  }

  /** Nearest slower car that stands in the way of the given lane. */
  private findBlocker(
    cars: readonly CarSnapshot[],
    car: CarSnapshot,
    lane: number,
  ): CarSnapshot | null {
    let blocker: CarSnapshot | null = null;
    let nearest = Number.POSITIVE_INFINITY;
    for (const other of cars) {
      if (other === car) continue;
      const ahead = this.wrap(other.progress - car.progress);
      const closing = Math.max(0, car.speed - other.speed);
      const isInTheWay =
        Math.abs(other.lateral - lane) < PASSING_ROOM ||
        Math.abs(other.lateral - car.lateral) < PASSING_ROOM * 0.75;
      if (ahead < nearest && ahead < 5 + closing * 1.2 && isInTheWay) {
        blocker = other;
        nearest = ahead;
      }
    }
    return blocker;
  }

  /** Lane next to the blocker, on the side that is closer and wide enough. */
  private passingLane(blocker: CarSnapshot, car: CarSnapshot): number {
    const edge = this.track.roadHalfWidth - WALL_ROOM;
    const left = blocker.lateral - PASSING_ROOM;
    const right = blocker.lateral + PASSING_ROOM;
    if (left < -edge) return right;
    if (right > edge) return left;
    return Math.abs(left - car.lateral) < Math.abs(right - car.lateral)
      ? left
      : right;
  }

  private isBackingAway(car: CarSnapshot): boolean {
    if (this.reverseTicks > 0) {
      this.reverseTicks -= 1;
      return true;
    }
    this.stuckTicks = car.speed < STUCK_SPEED ? this.stuckTicks + 1 : 0;
    if (this.stuckTicks < STUCK_TICKS) return false;
    this.stuckTicks = 0;
    this.reverseTicks = REVERSE_TICKS;
    return true;
  }
}
