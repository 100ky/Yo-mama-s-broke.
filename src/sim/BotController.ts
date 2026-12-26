import { createPrng, type Prng } from './prng';
import { locateOnTrack, offsetFromCentre, type Track } from './track';
import {
  type CarInput,
  type CarSnapshot,
  countBrokenParts,
  type PickupSnapshot,
  type WorldSnapshot,
} from './types';

export interface BotSkill {
  /** Speed the bot holds while the rival is level with it [m/s]. */
  pace: number;
  /** Where on the road it likes to be [m to the right of the centreline]. */
  lane: number;
  /** 0..1: eagerness to shove/sideswipe nearby moving cars. */
  aggression?: number;
  /** 0..1: frequency of driving mistakes (wide bends, over-drift, etc.). */
  clumsiness?: number;
}

type MistakeKind = 'wide' | 'overdrift' | 'hesitate' | 'bad-jump';

const STEER_GAIN = 3;
/** The steering target lies this far ahead [m]. */
const AIM_DISTANCE = 10;
/** Direction error that is worth a drift [rad]. */
const DRIFT_ERROR = 0.35;
/** Throttle that only makes up for the drag. */
const HOLD_THROTTLE = 0.25;

/**
 * Bots do not wait for rivals ahead; when behind they push a little harder
 * [m/s per metre].
 */
const HURRY_PER_METRE = 0.22;
const HURRY_LIMIT = 5;
const COOL_DOWN_PACE = 17;

/** Slower cars might fall short, so nobody dawdles this close to a jump [m]. */
const RUN_UP = 45;
const JUMP_PACE = 26;

/** Sideways room two cars need to pass each other [m]. */
const PASSING_ROOM = 2.3;
const AGGRESSIVE_PASSING_ROOM = 1.7;
/** Room between a passing car and the wall [m]. */
const WALL_ROOM = 1.3;
/** How fast a bot changes lanes [m per tick]. */
const LANE_STEP = 0.07;

/** Bumping and shoving parameters. */
const RAM_MIN_AHEAD = -2.2;
const RAM_MAX_AHEAD = 6.5;
const RAM_LATERAL_RANGE = 4.2;
const RAM_MIN_TARGET_SPEED = 5;
const RAM_TICKS_MIN = 26;
const RAM_TICKS_MAX = 46;
const RAM_COOLDOWN_MIN = 85;
const RAM_COOLDOWN_MAX = 175;
const RAM_LANE_STEP = 0.16;
const SHOVE_BOOST = 2.6;

/** Collision rattle parameters. */
const RATTLE_IMPACT = 3.5;
const RATTLE_TICKS = 22;
const RATTLE_STEER = 0.35;

/** Human-like mistake parameters. */
const MISTAKE_CHECK_INTERVAL = 24;
const MISTAKE_COOLDOWN_MIN = 150;
const MISTAKE_COOLDOWN_MAX = 290;
const BEND_CURVATURE = 0.04;
const JUMP_MISTAKE_MIN_DIST = 12;
const JUMP_MISTAKE_MAX_DIST = 26;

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
  private readonly rivalIndices: readonly number[];
  /** Where the road breaks off, as distances from the start line [m]. */
  private readonly edges: readonly number[];
  private lane = 0;
  private laneMood = 0;
  private paceMood = 0;
  private moodTicks = 0;
  private stuckTicks = 0;
  private reverseTicks = 0;

  private ramTarget = -1;
  private ramTicks = 0;
  private ramCooldown = 45;

  private rattleTicks = 0;
  private rattleSteer = 0;

  private mistake: MistakeKind | null = null;
  private mistakeTicks = 0;
  private mistakeHalf = 0;
  private mistakeSide = 1;
  private mistakeCooldown = 90;
  private mistakeCheckTicks = 0;
  private jumpApproachEdge = -1;
  private itemHoldTicks = 0;

  /** `index` is the driven car, `rivals` are the cars to race against. */
  constructor(
    track: Track,
    skill: BotSkill,
    seed: number,
    index: number,
    rivals: number | readonly number[],
  ) {
    this.track = track;
    this.skill = skill;
    this.prng = createPrng(seed);
    this.index = index;
    this.rivalIndices = typeof rivals === 'number' ? [rivals] : rivals;
    this.edges = track.samples.flatMap(({ hasRoad }, i, { length }) =>
      !hasRoad && track.samples[(i + length - 1) % length].hasRoad
        ? [i * track.spacing]
        : [],
    );
  }

  /** Call once per tick. */
  drive({ race, cars, pickups }: WorldSnapshot): CarInput {
    const car = cars[this.index];
    if (race.countdownTicks > 0 || car.isHeld) {
      this.lane = car.lateral;
      this.stuckTicks = 0;
      this.itemHoldTicks = 0;
      this.resetTransient();
      return { throttle: 0, steer: 0, drift: false, useItem: false };
    }

    const aggression = this.skill.aggression ?? 0;
    const clumsiness = this.skill.clumsiness ?? 0;
    const hasFinished = car.lapTimesMs.length >= race.totalLaps;

    this.changeMood(clumsiness);
    this.updateRattle(car, aggression, clumsiness);

    const { samples, spacing } = this.track;
    const aimAt = this.wrap(car.progress + AIM_DISTANCE);
    const sample = samples[Math.floor(aimAt / spacing) % samples.length];

    let pace = this.skill.pace + this.paceMood;
    if (hasFinished) {
      pace = COOL_DOWN_PACE;
      this.clearMistake();
      this.clearRam();
    } else if (this.rivalIndices.length > 0) {
      let rivalProgress = Number.NEGATIVE_INFINITY;
      for (const rivalIndex of this.rivalIndices) {
        rivalProgress = Math.max(rivalProgress, cars[rivalIndex].progress);
      }
      const gap = rivalProgress - car.progress;
      if (gap > 0) pace += Math.min(gap * HURRY_PER_METRE, HURRY_LIMIT);
    }

    const isNearJump = this.edges.some(
      (edge) => this.wrap(edge - car.progress) < RUN_UP,
    );
    const nearJumpEdge =
      this.edges.find((edge) => {
        const dist = this.wrap(edge - car.progress);
        return dist >= JUMP_MISTAKE_MIN_DIST && dist <= JUMP_MISTAKE_MAX_DIST;
      }) ?? -1;

    if (!hasFinished) {
      this.updateMistake(car, sample, clumsiness, nearJumpEdge);
      this.updateRam(cars, car, aggression, isNearJump);
    }

    // Tight bends leave less room for a favourite side of the road
    let lane =
      (this.skill.lane + this.laneMood) / (1 + Math.abs(sample.curvature) * 10);
    let laneStep = LANE_STEP;

    const rammingTarget =
      this.ramTicks > 0 && this.ramTarget >= 0 ? cars[this.ramTarget] : null;
    if (rammingTarget) {
      lane = clamp(rammingTarget.lateral, this.track.roadHalfWidth - 0.6);
      laneStep = RAM_LANE_STEP;
      pace = Math.max(pace, rammingTarget.speed + SHOVE_BOOST);
    } else {
      const blocker = this.findBlocker(cars, car, lane, aggression);
      if (blocker) {
        const room =
          aggression >= 0.4 && blocker.speed >= RAM_MIN_TARGET_SPEED
            ? AGGRESSIVE_PASSING_ROOM
            : PASSING_ROOM;
        lane = this.passingLane(blocker, car, room);
        const isSqueezed =
          Math.abs(blocker.lateral - car.lateral) < room * 0.75 &&
          this.wrap(blocker.progress - car.progress) < 4;
        if (
          isSqueezed &&
          (aggression < 0.4 || blocker.speed < RAM_MIN_TARGET_SPEED)
        ) {
          pace = Math.min(pace, blocker.speed);
        }
      } else if (!this.mistake && !hasFinished) {
        const targetPickup = this.findDesiredPickup(pickups, car);
        if (targetPickup !== null) {
          lane = clamp(targetPickup, this.track.roadHalfWidth - 1.2);
        }
      }
    }

    if (this.mistake === 'wide') {
      lane = this.mistakeSide * (this.track.roadHalfWidth - 0.15);
      laneStep = Math.max(laneStep, 0.12);
    } else if (this.mistake === 'hesitate') {
      lane = clamp(
        lane + this.mistakeSide * 1.4,
        this.track.roadHalfWidth - 0.6,
      );
    } else if (this.mistake === 'bad-jump') {
      lane = this.mistakeSide * (this.track.roadHalfWidth - 0.3);
      laneStep = Math.max(laneStep, 0.14);
    }

    if (isNearJump && this.mistake !== 'bad-jump') {
      pace = Math.max(pace, JUMP_PACE);
    }
    this.lane += clamp(lane - this.lane, laneStep);

    const target = offsetFromCentre(sample, this.lane);
    const turn =
      Math.atan2(car.position.x - target.x, car.position.z - target.z) -
      car.yaw;
    const error = Math.atan2(Math.sin(turn), Math.cos(turn));
    let steer = clamp(-error * STEER_GAIN, 1);
    let drift = Math.abs(error) > DRIFT_ERROR;
    let throttle = Math.max(0, Math.min(1, pace - car.speed + HOLD_THROTTLE));

    if (this.mistake === 'wide') {
      steer *= 0.55;
    } else if (this.mistake === 'overdrift') {
      drift = true;
      steer = clamp(
        steer + this.mistakeSide * 0.42 * Math.sin(this.mistakeTicks * 0.25),
        1,
      );
    } else if (this.mistake === 'hesitate') {
      throttle = this.mistakeTicks > this.mistakeHalf ? -0.2 : 0;
    } else if (this.mistake === 'bad-jump') {
      steer = clamp(steer + this.mistakeSide * 0.25, 1);
    }

    if (this.rattleTicks > 0) {
      steer = clamp(steer + this.rattleSteer, 1);
    }

    if (this.isBackingAway(car)) {
      this.clearMistake();
      this.clearRam();
      return { throttle: -1, steer: -steer, drift: false, useItem: false };
    }
    const useItem =
      !hasFinished &&
      !car.isStunned &&
      this.shouldUseItem(cars, car, error, isNearJump);
    return {
      throttle,
      steer,
      drift,
      useItem,
    };
  }

  private findDesiredPickup(
    pickups: readonly PickupSnapshot[],
    car: CarSnapshot,
  ): number | null {
    const wantsPart = car.damageMask !== 0 || car.hp < car.maxHp * 0.75;
    const wantsItem = car.heldItem === null;
    if (!wantsPart && !wantsItem) return null;

    let bestLateral: number | null = null;
    let bestAhead = Number.POSITIVE_INFINITY;
    for (const pickup of pickups) {
      if (!pickup.active) continue;
      const isPart = pickup.kind === 'screw' || pickup.kind === 'nut';
      if (wantsPart ? !isPart : pickup.kind !== 'item-box') continue;
      const pos = locateOnTrack(
        this.track,
        pickup.position.x,
        pickup.position.z,
      );
      const ahead = this.wrap(pos.distance - car.progress);
      const minDist = isPart ? 4 : 6;
      const maxDist = isPart ? 24 : 26;
      if (ahead >= minDist && ahead <= maxDist && ahead < bestAhead) {
        bestAhead = ahead;
        bestLateral = pos.lateral;
      }
    }
    return bestLateral;
  }

  private shouldUseItem(
    cars: readonly CarSnapshot[],
    car: CarSnapshot,
    error: number,
    isNearJump: boolean,
  ): boolean {
    const item = car.heldItem;
    if (!item) {
      this.itemHoldTicks = 0;
      return false;
    }
    this.itemHoldTicks += 1;

    if (item === 'magnet-wrench') {
      return countBrokenParts(car.damageMask) >= 2 || this.itemHoldTicks > 120;
    }
    if (item === 'spring-boost') {
      return Math.abs(error) < 0.22 || isNearJump || this.itemHoldTicks > 140;
    }
    if (item === 'marble' || item === 'homing-marble') {
      for (const other of cars) {
        if (other === car || other.isHeld) continue;
        const ahead = this.wrap(other.progress - car.progress);
        const aligned =
          item === 'homing-marble' ||
          Math.abs(other.lateral - car.lateral) < 2.2;
        if (ahead >= 4 && ahead <= 45 && aligned) {
          this.itemHoldTicks = 0;
          return true;
        }
      }
      return this.itemHoldTicks > 300;
    }
    // lego: drop when a rival trails behind or when cornering
    for (const other of cars) {
      if (other === car || other.isHeld) continue;
      const behind = this.wrap(car.progress - other.progress);
      if (behind >= 1 && behind <= 18) {
        this.itemHoldTicks = 0;
        return true;
      }
    }
    return Math.abs(error) > DRIFT_ERROR && this.itemHoldTicks > 90;
  }

  private resetTransient(): void {
    this.clearMistake();
    this.clearRam();
    this.rattleTicks = 0;
    this.rattleSteer = 0;
    this.jumpApproachEdge = -1;
  }

  private clearMistake(): void {
    this.mistake = null;
    this.mistakeTicks = 0;
    this.mistakeHalf = 0;
  }

  private clearRam(): void {
    this.ramTicks = 0;
    this.ramTarget = -1;
  }

  /** Every few seconds the bot shifts its line and speed a little. */
  private changeMood(clumsiness: number): void {
    this.moodTicks -= 1;
    if (this.moodTicks > 0) return;
    this.moodTicks = this.prng.range(90, 240);
    const laneRange = 1.2 + clumsiness * 0.9;
    this.laneMood = this.prng.range(-laneRange, laneRange);
    this.paceMood = this.prng.range(-0.7, 0.7);
  }

  private updateRattle(
    car: CarSnapshot,
    aggression: number,
    clumsiness: number,
  ): void {
    if (this.rattleTicks > 0) this.rattleTicks -= 1;
    if (car.impact < RATTLE_IMPACT) return;
    if (this.rattleTicks === 0 && clumsiness > 0) {
      this.rattleTicks = Math.round(RATTLE_TICKS * (0.5 + clumsiness * 0.6));
      this.rattleSteer =
        (this.prng.next() < 0.5 ? -1 : 1) *
        RATTLE_STEER *
        (0.5 + clumsiness * 0.5);
    }
    if (aggression > 0) {
      this.ramCooldown = Math.floor(this.ramCooldown * 0.4);
    }
  }

  private updateRam(
    cars: readonly CarSnapshot[],
    car: CarSnapshot,
    aggression: number,
    isNearJump: boolean,
  ): void {
    if (this.ramCooldown > 0) this.ramCooldown -= 1;
    if (this.ramTicks > 0) {
      this.ramTicks -= 1;
      const target = this.ramTarget >= 0 ? cars[this.ramTarget] : undefined;
      if (!target || !this.isValidRamTarget(car, target, isNearJump, 1.5)) {
        this.clearRam();
      }
      return;
    }

    if (
      aggression <= 0 ||
      this.ramCooldown > 0 ||
      isNearJump ||
      car.speed <= 10 ||
      this.mistake
    ) {
      return;
    }

    let bestIndex = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < cars.length; i += 1) {
      if (i === this.index) continue;
      const other = cars[i];
      if (!this.isValidRamTarget(car, other, isNearJump, 0)) continue;
      const ahead = this.signedWrap(other.progress - car.progress);
      const dist = Math.hypot(ahead, other.lateral - car.lateral);
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = i;
      }
    }

    if (bestIndex === -1) return;
    if (this.prng.next() < 0.25 + aggression * 0.55) {
      this.ramTarget = bestIndex;
      this.ramTicks = Math.round(this.prng.range(RAM_TICKS_MIN, RAM_TICKS_MAX));
      this.ramCooldown = Math.round(
        this.prng.range(RAM_COOLDOWN_MIN, RAM_COOLDOWN_MAX) *
          (1.25 - aggression * 0.5),
      );
    } else {
      this.ramCooldown = Math.round(this.prng.range(24, 52));
    }
  }

  private isValidRamTarget(
    car: CarSnapshot,
    target: CarSnapshot,
    isNearJump: boolean,
    margin: number,
  ): boolean {
    if (isNearJump || target.isHeld || target.speed < RAM_MIN_TARGET_SPEED) {
      return false;
    }
    const ahead = this.signedWrap(target.progress - car.progress);
    const minAhead = RAM_MIN_AHEAD - margin;
    const maxAhead = RAM_MAX_AHEAD + (margin > 0 ? 2 : 0);
    return (
      ahead >= minAhead &&
      ahead <= maxAhead &&
      Math.abs(target.lateral - car.lateral) < RAM_LATERAL_RANGE + margin
    );
  }

  private updateMistake(
    car: CarSnapshot,
    sample: { curvature: number },
    clumsiness: number,
    nearJumpEdge: number,
  ): void {
    if (this.mistakeCooldown > 0) this.mistakeCooldown -= 1;
    if (this.mistakeTicks > 0) {
      this.mistakeTicks -= 1;
      if (this.mistakeTicks === 0) this.clearMistake();
    }

    if (nearJumpEdge !== this.jumpApproachEdge) {
      this.jumpApproachEdge = nearJumpEdge;
      if (
        nearJumpEdge !== -1 &&
        clumsiness > 0 &&
        !this.mistake &&
        this.mistakeCooldown <= 0 &&
        car.speed > 16 &&
        this.prng.next() < clumsiness * 0.14
      ) {
        this.startMistake(
          'bad-jump',
          this.prng.range(28, 40),
          this.prng.next() < 0.5 ? -1 : 1,
          this.prng.range(220, 320),
        );
        return;
      }
    }

    if (
      this.mistake ||
      this.mistakeCooldown > 0 ||
      clumsiness <= 0 ||
      car.speed <= 16 ||
      nearJumpEdge !== -1
    ) {
      return;
    }

    this.mistakeCheckTicks -= 1;
    if (this.mistakeCheckTicks > 0) return;
    this.mistakeCheckTicks = MISTAKE_CHECK_INTERVAL;

    const cooldownScale = 1.3 - clumsiness * 0.45;
    const nextCooldown =
      this.prng.range(MISTAKE_COOLDOWN_MIN, MISTAKE_COOLDOWN_MAX) *
      cooldownScale;

    if (Math.abs(sample.curvature) > BEND_CURVATURE) {
      if (this.prng.next() < clumsiness * 0.24) {
        if (this.prng.next() < 0.65) {
          this.startMistake(
            'wide',
            this.prng.range(34, 52),
            -Math.sign(sample.curvature),
            nextCooldown,
          );
        } else {
          this.startMistake(
            'overdrift',
            this.prng.range(28, 44),
            Math.sign(sample.curvature) || 1,
            nextCooldown,
          );
        }
      }
    } else if (this.prng.next() < clumsiness * 0.08) {
      if (this.prng.next() < 0.55) {
        this.startMistake(
          'overdrift',
          this.prng.range(28, 44),
          this.prng.next() < 0.5 ? -1 : 1,
          nextCooldown,
        );
      } else {
        this.startMistake(
          'hesitate',
          this.prng.range(22, 36),
          this.prng.next() < 0.5 ? -1 : 1,
          nextCooldown,
        );
      }
    }
  }

  private startMistake(
    kind: MistakeKind,
    ticks: number,
    side: number,
    cooldown: number,
  ): void {
    const roundedTicks = Math.round(ticks);
    this.mistake = kind;
    this.mistakeTicks = roundedTicks;
    this.mistakeHalf = roundedTicks / 2;
    this.mistakeSide = side;
    this.mistakeCooldown = Math.round(cooldown);
    this.clearRam();
  }

  private wrap(distance: number): number {
    const { length } = this.track;
    return ((distance % length) + length) % length;
  }

  private signedWrap(distance: number): number {
    const { length } = this.track;
    const wrapped = this.wrap(distance);
    return wrapped > length / 2 ? wrapped - length : wrapped;
  }

  /** Nearest slower car that stands in the way of the given lane. */
  private findBlocker(
    cars: readonly CarSnapshot[],
    car: CarSnapshot,
    lane: number,
    aggression: number,
  ): CarSnapshot | null {
    let blocker: CarSnapshot | null = null;
    let nearest = Number.POSITIVE_INFINITY;
    for (const other of cars) {
      if (other === car) continue;
      const room =
        aggression >= 0.4 && other.speed >= RAM_MIN_TARGET_SPEED
          ? AGGRESSIVE_PASSING_ROOM
          : PASSING_ROOM;
      const ahead = this.wrap(other.progress - car.progress);
      const closing = Math.max(0, car.speed - other.speed);
      const isInTheWay =
        Math.abs(other.lateral - lane) < room ||
        Math.abs(other.lateral - car.lateral) < room * 0.75;
      if (ahead < nearest && ahead < 5 + closing * 1.2 && isInTheWay) {
        blocker = other;
        nearest = ahead;
      }
    }
    return blocker;
  }

  /** Lane next to the blocker, on the side that is closer and wide enough. */
  private passingLane(
    blocker: CarSnapshot,
    car: CarSnapshot,
    room: number,
  ): number {
    const edge = this.track.roadHalfWidth - WALL_ROOM;
    const left = blocker.lateral - room;
    const right = blocker.lateral + room;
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
