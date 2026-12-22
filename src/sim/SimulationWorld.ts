import RAPIER from '@dimforge/rapier3d-compat';
import { LapTracker } from './LapTracker';
import { createPrng, type Prng } from './prng';
import { buildWallSegments, offsetFromCentre, type Track } from './track';
import {
  type CarInput,
  type CarSnapshot,
  FIXED_DT,
  TICK_MS,
  type WorldSnapshot,
} from './types';

let rapierInitPromise: Promise<void> | null = null;

export function ensureRapierInit(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

/** 3 seconds */
export const COUNTDOWN_TICKS = 180;
/** How far behind the start line the first car waits for GO [m]. */
const GRID_DISTANCE = 8;
/** Every other car waits this much further back [m], on the other side. */
const GRID_STAGGER = 2.6;
const GRID_LATERAL = 2.3;

const GROUND_MARGIN = 30;
const WALL_HEIGHT = 2.5;
const WALL_THICKNESS = 1;
const CAR_RADIUS = 0.7;
/** Cars bump into each other with a capsule as long and wide as their body. */
const BUMPER_RADIUS = 0.85;
const BUMPER_HALF_LENGTH = 0.5;

/** Collision groups: what a collider is in the upper half, what it hits below. */
const IS_TRACK = 1;
const IS_CAR = 2;
const IS_BUMPER = 4;
const TRACK_GROUPS = (IS_TRACK << 16) | IS_CAR;
const CAR_GROUPS = (IS_CAR << 16) | IS_TRACK;
const BUMPER_GROUPS = (IS_BUMPER << 16) | IS_BUMPER;

const GRAVITY = { x: 0, y: -24, z: 0 };
const MAX_FORWARD_SPEED = 28;
const MAX_REVERSE_SPEED = 11;
const ACCELERATION = 26;
const BRAKE_DECELERATION = 34;
const COAST_DRAG = 1.9;
const TURN_RATE = 2.3;
const DRIFT_TURN_BONUS = 1.45;
const NORMAL_GRIP = 10.5;
const DRIFT_GRIP = 2.8;
const RAYCAST_MARGIN = 0.35;
/** Damping and floor friction take less than this from a free car [m/s]. */
const MIN_IMPACT = 0.25;

interface CarEntity {
  id: string;
  body: RAPIER.RigidBody;
  bumper: RAPIER.Collider;
  yaw: number;
  steer: number;
  isDrifting: boolean;
  isGrounded: boolean;
  impact: number;
  damageMask: number;
  laps: LapTracker;
}

export class SimulationWorld {
  readonly prng: Prng;
  private readonly track: Track;
  private readonly seed: number;
  private readonly world: RAPIER.World;
  private readonly cars: readonly CarEntity[];
  private readonly groundRay: RAPIER.Ray;
  private readonly bumperTurn = { x: 0, y: 0, z: 0, w: 1 };
  private tick = 0;

  private constructor(track: Track, carIds: readonly string[], seed: number) {
    this.track = track;
    this.seed = seed;
    this.prng = createPrng(seed);
    this.world = new RAPIER.World(GRAVITY);
    this.groundRay = new RAPIER.Ray(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
    );
    this.buildTrackColliders();
    this.cars = carIds.map((id, slot) => this.spawnCarOnGrid(id, slot));
  }

  /** Cars line up on the grid in the given order, the first one in front. */
  static async create(
    track: Track,
    carIds: readonly string[],
    seed = 1,
  ): Promise<SimulationWorld> {
    await ensureRapierInit();
    return new SimulationWorld(track, carIds, seed);
  }

  /**
   * Disposes this world and returns a new one with the same track, cars and seed.
   * Rebuilding instead of resetting fields means no state can leak into the
   * next race.
   */
  restart(): SimulationWorld {
    const carIds = this.cars.map(({ id }) => id);
    this.dispose();
    return new SimulationWorld(this.track, carIds, this.seed);
  }

  private buildTrackColliders(): void {
    const { samples } = this.track;
    const groundHalfSize =
      GROUND_MARGIN +
      Math.max(
        ...samples.map(({ x, z }) => Math.max(Math.abs(x), Math.abs(z))),
      );

    const floorBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const floorCollider = RAPIER.ColliderDesc.cuboid(
      groundHalfSize,
      0.5,
      groundHalfSize,
    )
      .setTranslation(0, -0.5, 0)
      .setCollisionGroups(TRACK_GROUPS)
      .setFriction(0.1)
      .setRestitution(0);
    this.world.createCollider(floorCollider, floorBody);

    for (const wall of buildWallSegments(this.track, WALL_THICKNESS)) {
      const desc = RAPIER.ColliderDesc.cuboid(
        wall.halfLength,
        WALL_HEIGHT * 0.5,
        WALL_THICKNESS * 0.5,
      )
        .setTranslation(wall.x, WALL_HEIGHT * 0.5, wall.z)
        .setRotation({
          x: 0,
          y: Math.sin(wall.yaw / 2),
          z: 0,
          w: Math.cos(wall.yaw / 2),
        })
        .setCollisionGroups(TRACK_GROUPS)
        .setRestitution(0.35)
        .setFriction(0.2);
      this.world.createCollider(desc, floorBody);
    }
  }

  private spawnCarOnGrid(id: string, slot: number): CarEntity {
    const line = this.track.samples[0];
    const { dirX, dirZ } = line;
    const side = offsetFromCentre(
      line,
      slot % 2 === 0 ? -GRID_LATERAL : GRID_LATERAL,
    );
    const distance = GRID_DISTANCE + slot * GRID_STAGGER;
    const x = side.x - dirX * distance;
    const z = side.z - dirZ * distance;

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, CAR_RADIUS + 0.05, z)
      .lockRotations()
      .setLinearDamping(0.25)
      .setCanSleep(false);
    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.ball(CAR_RADIUS)
      .setCollisionGroups(CAR_GROUPS)
      .setFriction(0)
      .setRestitution(0.15)
      .setMass(120);
    this.world.createCollider(colliderDesc, body);

    const bumperDesc = RAPIER.ColliderDesc.capsule(
      BUMPER_HALF_LENGTH,
      BUMPER_RADIUS,
    )
      .setCollisionGroups(BUMPER_GROUPS)
      .setFriction(0)
      .setRestitution(0.4)
      .setMass(0);
    const bumper = this.world.createCollider(bumperDesc, body);

    return {
      id,
      body,
      bumper,
      yaw: Math.atan2(-dirX, -dirZ),
      steer: 0,
      isDrifting: false,
      isGrounded: true,
      impact: 0,
      damageMask: 0,
      laps: new LapTracker(this.track, x, z),
    };
  }

  /** Moves the world by one tick; inputs go in the order of snapshot.cars. */
  step(inputs: readonly CarInput[]): WorldSnapshot {
    this.cars.forEach((car, i) => {
      this.driveCar(car, inputs[i]);
    });

    const intended = this.cars.map(({ body }) => body.linvel());
    this.world.timestep = FIXED_DT;
    this.world.step();
    this.tick += 1;

    this.cars.forEach((car, i) => {
      const { x, z } = car.body.translation();
      car.laps.update(x, z, this.getRaceTimeMs());

      const vel = car.body.linvel();
      const impact = Math.hypot(vel.x - intended[i].x, vel.z - intended[i].z);
      car.impact = impact < MIN_IMPACT ? 0 : impact;
    });

    return this.getSnapshot();
  }

  private driveCar(car: CarEntity, input: CarInput): void {
    const pos = car.body.translation();
    const vel = car.body.linvel();

    this.groundRay.origin.x = pos.x;
    this.groundRay.origin.y = pos.y;
    this.groundRay.origin.z = pos.z;
    const hit = this.world.castRay(
      this.groundRay,
      CAR_RADIUS + RAYCAST_MARGIN,
      true,
      undefined,
      CAR_GROUPS,
    );
    car.isGrounded = hit !== null;

    // The engine is cut on the grid; steering stays live
    const clampedThrottle =
      this.getCountdownTicks() === 0
        ? Math.max(-1, Math.min(1, input.throttle))
        : 0;
    const clampedSteer = Math.max(-1, Math.min(1, input.steer));
    car.steer = clampedSteer;

    // Facing unit vector in XZ plane: yaw = 0 faces -Z
    let forwardX = -Math.sin(car.yaw);
    let forwardZ = -Math.cos(car.yaw);
    let rightX = Math.cos(car.yaw);
    let rightZ = -Math.sin(car.yaw);

    let forwardSpeed = vel.x * forwardX + vel.z * forwardZ;
    let lateralSpeed = vel.x * rightX + vel.z * rightZ;

    const canDrift =
      input.drift && car.isGrounded && Math.abs(forwardSpeed) > 6;
    car.isDrifting = canDrift;

    if (car.isGrounded) {
      const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 7);
      const directionSign = forwardSpeed >= -0.5 ? 1 : -1;
      const turnRate = canDrift ? TURN_RATE * DRIFT_TURN_BONUS : TURN_RATE;
      car.yaw -=
        clampedSteer * turnRate * speedFactor * directionSign * FIXED_DT;

      forwardX = -Math.sin(car.yaw);
      forwardZ = -Math.cos(car.yaw);
      rightX = Math.cos(car.yaw);
      rightZ = -Math.sin(car.yaw);

      if (clampedThrottle > 0) {
        forwardSpeed += clampedThrottle * ACCELERATION * FIXED_DT;
      } else if (clampedThrottle < 0) {
        const accel =
          forwardSpeed > 0.5 ? BRAKE_DECELERATION : ACCELERATION * 0.7;
        forwardSpeed += clampedThrottle * accel * FIXED_DT;
      } else {
        forwardSpeed *= Math.max(0, 1 - COAST_DRAG * FIXED_DT);
      }

      forwardSpeed = Math.max(
        -MAX_REVERSE_SPEED,
        Math.min(MAX_FORWARD_SPEED, forwardSpeed),
      );

      const grip = canDrift ? DRIFT_GRIP : NORMAL_GRIP;
      lateralSpeed *= Math.max(0, 1 - grip * FIXED_DT);

      car.body.setLinvel(
        {
          x: forwardX * forwardSpeed + rightX * lateralSpeed,
          y: vel.y,
          z: forwardZ * forwardSpeed + rightZ * lateralSpeed,
        },
        true,
      );
    }

    // The body itself never rotates, so the capsule is laid along the car here
    const halfTurn = Math.SQRT1_2;
    const cos = Math.cos(car.yaw / 2) * halfTurn;
    const sin = Math.sin(car.yaw / 2) * halfTurn;
    this.bumperTurn.x = cos;
    this.bumperTurn.y = sin;
    this.bumperTurn.z = -sin;
    this.bumperTurn.w = cos;
    car.bumper.setRotationWrtParent(this.bumperTurn);
  }

  getTick(): number {
    return this.tick;
  }

  private getCountdownTicks(): number {
    return Math.max(0, COUNTDOWN_TICKS - this.tick);
  }

  private getRaceTimeMs(): number {
    return Math.max(0, this.tick - COUNTDOWN_TICKS) * TICK_MS;
  }

  getSnapshot(): WorldSnapshot {
    const order = [...this.cars].sort((a, b) => {
      if (a.laps.isFinished && b.laps.isFinished) {
        return a.laps.lapStartMs - b.laps.lapStartMs;
      }
      if (a.laps.isFinished !== b.laps.isFinished) {
        return a.laps.isFinished ? -1 : 1;
      }
      return b.laps.progress - a.laps.progress;
    });

    const cars = this.cars.map((car): CarSnapshot => {
      const pos = car.body.translation();
      const vel = car.body.linvel();
      return {
        id: car.id,
        position: { x: pos.x, y: pos.y - CAR_RADIUS, z: pos.z },
        yaw: car.yaw,
        speed: Math.hypot(vel.x, vel.z),
        steer: car.steer,
        isDrifting: car.isDrifting,
        isGrounded: car.isGrounded,
        impact: car.impact,
        damageMask: car.damageMask,
        progress: car.laps.progress,
        lateral: car.laps.lateral,
        place: order.indexOf(car) + 1,
        lapTimesMs: car.laps.lapTimesMs,
        isWrongWay: car.laps.isWrongWay,
      };
    });

    return {
      tick: this.tick,
      race: {
        totalLaps: this.track.laps,
        countdownTicks: this.getCountdownTicks(),
        timeMs: this.getRaceTimeMs(),
      },
      cars,
    };
  }

  dispose(): void {
    this.world.free();
  }
}
