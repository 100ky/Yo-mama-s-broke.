import RAPIER from '@dimforge/rapier3d-compat';
import { LapTracker } from './LapTracker';
import { createPrng, type Prng } from './prng';
import {
  buildRoadMesh,
  buildWallMeshes,
  offsetFromCentre,
  type Track,
  type TrackSample,
  type TriangleMesh,
} from './track';
import {
  type CarInput,
  type CarSnapshot,
  COUNTDOWN_TICKS,
  FIXED_DT,
  PLACING_TICKS,
  TICK_MS,
  type Vec3,
  type WorldSnapshot,
} from './types';
import { addScaled, cross, dot, getForward, normalize, UP } from './vec3';

let rapierInitPromise: Promise<void> | null = null;

export function ensureRapierInit(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

/** How long a hand takes to put a car on the grid, and from what height [m]. */
const PLACING_CARRY_TICKS = 84;
const PLACING_HEIGHT = 13;
/** How far behind the start line the first car waits for GO [m]. */
const GRID_DISTANCE = 8;
/** Every other car waits this much further back [m], on the other side. */
const GRID_STAGGER = 2.6;
const GRID_LATERAL = 2.3;

/** A car this deep below the road is not coming back on its own [m]. */
const FALL_DEPTH = 6.5;
/** A car that stands on something this much lower than the road has fallen [m]. */
const LEDGE_DEPTH = 1.5;
/** In water a car has to disappear first [m]. */
const SINK_DEPTH = 1.8;
const RESCUE_TICKS = 84;
/** The rescuing hand arches this high above the straight way back [m]. */
const RESCUE_LIFT = 8;
/** Samples between the edge of the gap and the spot where the car goes on. */
const RESCUE_RUN_OUT = 4;

const FLOOR_Y = -0.1;
const GROUND_MARGIN = 30;
/** Much taller than the drawn barriers, so that cars do not fly over them. */
const WALL_HEIGHT = 12;
const WALL_DEPTH = FALL_DEPTH + 2;
const ROAD_MARGIN = 1;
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
/** Gap between a rolling car and the road, so that they do not collide [m]. */
const ROAD_CLEARANCE = 0.02;
/** The road has to fall away from the car this fast to let it fly [m/s]. */
const TAKE_OFF_SPEED = 3;
/** Damping and floor friction take less than this from a free car [m/s]. */
const MIN_IMPACT = 0.25;
/** Part of the way to the lean of the road, or of the flight, made in a tick. */
const LEAN_FOLLOW = 0.25;
const FLIGHT_LEAN_FOLLOW = 0.07;
/** A flying car points its nose along its path up to this angle [rad]. */
const MAX_FLIGHT_PITCH = 0.7;

/** Way of a hand that holds a car. */
interface Carry {
  from: Vec3;
  to: Vec3;
  fromYaw: number;
  toYaw: number;
  /** Height of the arch above the straight line [m]. */
  lift: number;
  startTick: number;
  endTick: number;
}

interface CarEntity {
  id: string;
  body: RAPIER.RigidBody;
  bumper: RAPIER.Collider;
  /** Set while a hand holds the car; physics leaves it alone then. */
  carry: Carry | null;
  /** Normal of the road under the car, UP in the air. */
  normal: Vec3;
  /** Follows the normal without the edges between the flat bits of road. */
  up: Vec3;
  yaw: number;
  steer: number;
  isDrifting: boolean;
  isGrounded: boolean;
  impact: number;
  damageMask: number;
  laps: LapTracker;
}

/** Yaw of a car that drives along the track. */
function getYaw({ dirX, dirZ }: TrackSample): number {
  return Math.atan2(-dirX, -dirZ);
}

/** Centre of a car standing on the road next to a sample. */
function getStandingPoint(
  sample: TrackSample,
  lateral: number,
  forward = 0,
): Vec3 {
  const { x, y, z } = offsetFromCentre(sample, lateral);
  return {
    x: x + sample.dirX * forward,
    y: y + CAR_RADIUS + 0.05,
    z: z + sample.dirZ * forward,
  };
}

/** Roof direction of a flying car, whose nose follows its path. */
function getFlightLean({ body, yaw }: CarEntity): Vec3 {
  const vel = body.linvel();
  const forward = getForward(yaw, UP);
  const pitch = Math.max(
    -MAX_FLIGHT_PITCH,
    Math.min(MAX_FLIGHT_PITCH, Math.atan2(vel.y, Math.abs(dot(vel, forward)))),
  );
  return {
    x: -forward.x * Math.sin(pitch),
    y: Math.cos(pitch),
    z: -forward.z * Math.sin(pitch),
  };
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
    this.cars = carIds.map((id, slot) =>
      this.spawnCar(id, slot, carIds.length),
    );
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

    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const floor = RAPIER.ColliderDesc.cuboid(
      groundHalfSize,
      0.5,
      groundHalfSize,
    ).setTranslation(0, FLOOR_Y - 0.5, 0);
    const toCollider = ({ vertices, indices }: TriangleMesh) =>
      RAPIER.ColliderDesc.trimesh(
        vertices,
        indices,
        // Without it cars would trip over the edges between the triangles
        RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
      );

    for (const desc of [
      floor,
      toCollider(buildRoadMesh(this.track, ROAD_MARGIN)),
    ]) {
      desc.setCollisionGroups(TRACK_GROUPS).setFriction(0.1).setRestitution(0);
      this.world.createCollider(desc, body);
    }
    for (const wall of buildWallMeshes(this.track, WALL_HEIGHT, WALL_DEPTH)) {
      const desc = toCollider(wall)
        .setCollisionGroups(TRACK_GROUPS)
        .setFriction(0.2)
        .setRestitution(0.35);
      this.world.createCollider(desc, body);
    }
  }

  /** The car hangs in a hand above its place on the grid. */
  private spawnCar(id: string, slot: number, count: number): CarEntity {
    const line = this.track.samples[0];
    const distance = GRID_DISTANCE + slot * GRID_STAGGER;
    const spot = getStandingPoint(
      line,
      slot % 2 === 0 ? -GRID_LATERAL : GRID_LATERAL,
      -distance,
    );
    const above = addScaled(spot, UP, PLACING_HEIGHT);
    const yaw = getYaw(line);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(above.x, above.y, above.z)
      .lockRotations()
      .setLinearDamping(0.25)
      .setCanSleep(false)
      .setEnabled(false);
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

    const startTick = Math.round(
      ((PLACING_TICKS - PLACING_CARRY_TICKS) * slot) / count,
    );
    return {
      id,
      body,
      bumper,
      carry: {
        from: above,
        to: spot,
        fromYaw: yaw,
        toYaw: yaw,
        lift: 0,
        startTick,
        endTick: startTick + PLACING_CARRY_TICKS,
      },
      normal: UP,
      up: UP,
      yaw,
      steer: 0,
      isDrifting: false,
      isGrounded: false,
      impact: 0,
      damageMask: 0,
      laps: new LapTracker(this.track, spot.x, spot.z),
    };
  }

  /** Moves the world by one tick; inputs go in the order of snapshot.cars. */
  step(inputs: readonly CarInput[]): WorldSnapshot {
    this.cars.forEach((car, i) => {
      if (!car.carry) this.driveCar(car, inputs[i]);
    });

    const intended = this.cars.map(({ body }) =>
      addScaled(body.linvel(), GRAVITY, FIXED_DT),
    );
    this.world.timestep = FIXED_DT;
    this.world.step();
    this.tick += 1;

    this.cars.forEach((car, i) => {
      if (car.carry) {
        this.carryCar(car, car.carry);
      } else {
        this.leanWithRoad(car);
        // The road pushes along its normal, anything else is a hit
        const change = addScaled(car.body.linvel(), intended[i], -1);
        const hit = addScaled(change, car.normal, -dot(change, car.normal));
        const impact = Math.sqrt(dot(hit, hit));
        car.impact = impact < MIN_IMPACT ? 0 : impact;
      }

      const { x, z } = car.body.translation();
      car.laps.update(x, z, this.getRaceTimeMs());
      if (!car.carry && this.hasFallen(car)) this.rescueCar(car);
    });

    return this.getSnapshot();
  }

  /** The road or the floor right under the centre of a car, null in the air. */
  private findGround(centre: Vec3): RAPIER.RayColliderIntersection | null {
    this.groundRay.origin = centre;
    return this.world.castRayAndGetNormal(
      this.groundRay,
      CAR_RADIUS + RAYCAST_MARGIN,
      true,
      undefined,
      CAR_GROUPS,
    );
  }

  /** Leans the car with the road under it. */
  private leanWithRoad(car: CarEntity): void {
    const hit = this.findGround(car.body.translation());
    car.isGrounded = hit !== null;
    car.normal = hit?.normal ?? UP;

    const lean = car.isGrounded ? car.normal : getFlightLean(car);
    const follow = car.isGrounded ? LEAN_FOLLOW : FLIGHT_LEAN_FOLLOW;
    car.up = normalize(
      addScaled(addScaled(car.up, car.up, -follow), lean, follow),
    );
  }

  private hasFallen(car: CarEntity): boolean {
    const { roadY, lateral } = car.laps.position;
    const { waterY = roadY } = this.track;
    const depth = roadY - (car.body.translation().y - CAR_RADIUS);
    return (
      depth > Math.max(FALL_DEPTH, roadY - waterY + SINK_DEPTH) ||
      (car.isGrounded && depth > LEDGE_DEPTH) ||
      Math.abs(lateral) > this.track.roadHalfWidth
    );
  }

  /** A hand takes the car and puts it back on the road behind the gap. */
  private rescueCar(car: CarEntity): void {
    const { samples } = this.track;
    let edge = car.laps.position.segment;
    while (!samples[edge].hasRoad) {
      edge = (edge + 1) % samples.length;
    }
    const sample = samples[(edge + RESCUE_RUN_OUT) % samples.length];

    // On the side where there is more room between the others
    const [left, right] = [-GRID_LATERAL, GRID_LATERAL].map((lateral) => {
      const spot = getStandingPoint(sample, lateral);
      const room = Math.min(
        ...this.cars.map(({ body, carry }) => {
          const other = carry?.to ?? body.translation();
          return Math.hypot(other.x - spot.x, other.z - spot.z);
        }),
      );
      return { spot, room };
    });

    car.carry = {
      from: { ...car.body.translation() },
      to: left.room > right.room ? left.spot : right.spot,
      fromYaw: car.yaw,
      toYaw: getYaw(sample),
      lift: RESCUE_LIFT,
      startTick: this.tick,
      endTick: this.tick + RESCUE_TICKS,
    };
    car.body.setEnabled(false);
    car.isGrounded = false;
    car.isDrifting = false;
    car.impact = 0;
  }

  private carryCar(car: CarEntity, carry: Carry): void {
    const { from, to, fromYaw, toYaw, startTick, endTick } = carry;
    const t = (this.tick - startTick) / (endTick - startTick);
    const part = t <= 0 ? 0 : t * t * (3 - 2 * t);
    const position = addScaled(from, addScaled(to, from, -1), part);
    position.y += carry.lift * 4 * part * (1 - part);
    car.body.setTranslation(position, true);
    car.up = normalize(addScaled(car.up, UP, LEAN_FOLLOW));
    const turn = toYaw - fromYaw;
    car.yaw = fromYaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * part;

    if (this.tick < endTick) return;
    car.carry = null;
    car.isGrounded = true;
    car.normal = UP;
    car.body.setEnabled(true);
    car.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  private driveCar(car: CarEntity, input: CarInput): void {
    // The engine is cut on the grid; steering stays live
    const clampedThrottle =
      this.getCountdownTicks() === 0
        ? Math.max(-1, Math.min(1, input.throttle))
        : 0;
    const clampedSteer = Math.max(-1, Math.min(1, input.steer));
    car.steer = clampedSteer;

    // Everything happens in the plane of the road: yaw = 0 faces -Z
    const vel = car.body.linvel();
    let forward = getForward(car.yaw, car.normal);
    let forwardSpeed = dot(vel, forward);
    let lateralSpeed = dot(vel, cross(forward, car.normal));

    const canDrift =
      input.drift && car.isGrounded && Math.abs(forwardSpeed) > 6;
    car.isDrifting = canDrift;

    if (car.isGrounded) {
      const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 7);
      const directionSign = forwardSpeed >= -0.5 ? 1 : -1;
      const turnRate = canDrift ? TURN_RATE * DRIFT_TURN_BONUS : TURN_RATE;
      car.yaw -=
        clampedSteer * turnRate * speedFactor * directionSign * FIXED_DT;
      forward = getForward(car.yaw, car.normal);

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

      const along = addScaled({ x: 0, y: 0, z: 0 }, forward, forwardSpeed);
      const across = cross(forward, car.normal);
      const next = addScaled(
        addScaled(along, across, lateralSpeed),
        car.normal,
        dot(vel, car.normal),
      );
      car.body.setLinvel({ ...next, y: this.stickToRoad(car, next) }, true);
    }

    // The body itself never rotates, so the capsule is laid along the car here
    const w = 1 + forward.y;
    const size = Math.hypot(forward.x, forward.z, w);
    this.bumperTurn.x = forward.z / size;
    this.bumperTurn.z = -forward.x / size;
    this.bumperTurn.w = w / size;
    car.bumper.setRotationWrtParent(this.bumperTurn);
  }

  /**
   * Vertical speed with which the car stays on the road, whose bends on a slope
   * are made of flat bits: it would hop from one to another. A car takes off where
   * the road ends or falls away too quickly.
   */
  private stickToRoad({ body }: CarEntity, velocity: Vec3): number {
    const centre = body.translation();
    const next = addScaled(centre, velocity, FIXED_DT);
    const hit = this.findGround({ ...next, y: centre.y });
    if (!hit) return velocity.y;
    const roadY = centre.y - hit.timeOfImpact;
    const targetY = roadY + CAR_RADIUS / hit.normal.y + ROAD_CLEARANCE;
    const climb = (targetY - centre.y) / FIXED_DT;
    return velocity.y - climb > TAKE_OFF_SPEED
      ? velocity.y
      : climb - GRAVITY.y * FIXED_DT;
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
      const vel = car.body.linvel();
      return {
        id: car.id,
        position: addScaled(car.body.translation(), car.up, -CAR_RADIUS),
        yaw: car.yaw,
        up: car.up,
        speed: Math.hypot(vel.x, vel.z),
        steer: car.steer,
        isDrifting: car.isDrifting,
        isGrounded: car.isGrounded,
        isHeld: car.carry !== null,
        impact: car.impact,
        damageMask: car.damageMask,
        progress: car.laps.progress,
        lateral: car.laps.position.lateral,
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
