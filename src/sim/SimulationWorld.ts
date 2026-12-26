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
  countBrokenParts,
  FIXED_DT,
  type HazardKind,
  type HazardSnapshot,
  type ItemKind,
  type PickupKind,
  type PickupSnapshot,
  PLACING_TICKS,
  TICK_MS,
  type Vec3,
  type WorldSnapshot,
} from './types';
import { type CarBuild, STANDARD_BUILD } from './upgrades';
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
/** About as high as the wooden blocks, so a flying car can clear them. */
const WALL_HEIGHT = 1.2;
const WALL_DEPTH = FALL_DEPTH + 2;
const ROAD_MARGIN = 0.25;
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
const MAX_REVERSE_SPEED = 11;
const ACCELERATION = 26;
const BRAKE_DECELERATION = 34;
const COAST_DRAG = 1.9;
const BOOST_BONUS_SPEED = 9.5;
const BOOST_ACCELERATION = 46;
const BOOST_PAD_TICKS = 52;
const MINI_BOOST_TICKS = 16;
const SPRING_BOOST_TICKS = 90;
const WRENCH_BOOST_TICKS = 60;
const WRENCH_SHIELD_TICKS = 120;
const STUN_TICKS = 55;
const IMPACT_COOLDOWN_TICKS = 36;
const MAX_IMPACT_WEAR = 0.45;
const MAX_IMPACT_HP = 11;
const IMPACT_HP_MULTIPLIER = 12;
const DRIFT_TURN_BONUS = 1.45;
const NORMAL_GRIP = 10.5;
const DRIFT_GRIP = 2.8;
const RAYCAST_MARGIN = 0.35;
/** Pickups & hazards constants. */
const ITEM_BOX_RESPAWN_TICKS = 300;
const PART_RESPAWN_TICKS = 420;
const PICKUP_RADIUS = 2.1;
const PICKUP_HEIGHT = 2.2;
const HAZARD_RADIUS = 1.85;
const MARBLE_SPEED = 46;
const MARBLE_LIFETIME = 300;
const LEGO_LIFETIME = 1200;
const HOMING_RANGE = 55;
const HOMING_LATERAL_STEP = 0.24;
const PART_BITS = 4;
const SPARE_PART_COUNT = 12;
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

interface PickupEntity {
  id: number;
  kind: PickupKind;
  distance: number;
  lateral: number;
  position: Vec3;
  active: boolean;
  respawnTicks: number;
}

interface HazardEntity {
  id: number;
  kind: HazardKind;
  ownerIndex: number;
  distance: number;
  lateral: number;
  position: Vec3;
  yaw: number;
  lifeTicks: number;
  safeTicks: number;
}

interface CarEntity {
  id: string;
  body: RAPIER.RigidBody;
  bumper: RAPIER.Collider;
  build: CarBuild;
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
  hp: number;
  wear: number;
  heldItem: ItemKind | null;
  boostTicks: number;
  shieldTicks: number;
  stunTicks: number;
  impactCooldownTicks: number;
  prevUseItem: boolean;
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
  private readonly builds?: readonly CarBuild[];
  private readonly world: RAPIER.World;
  private readonly cars: readonly CarEntity[];
  private readonly pickups: PickupEntity[];
  private readonly hazards: HazardEntity[] = [];
  private nextHazardId = 1;
  private readonly groundRay: RAPIER.Ray;
  private readonly bumperTurn = { x: 0, y: 0, z: 0, w: 1 };
  private tick = 0;

  private constructor(
    track: Track,
    carIds: readonly string[],
    seed: number,
    builds?: readonly CarBuild[],
  ) {
    this.track = track;
    this.seed = seed;
    this.builds = builds;
    this.prng = createPrng(seed);
    this.world = new RAPIER.World(GRAVITY);
    this.groundRay = new RAPIER.Ray(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
    );
    this.buildTrackColliders();
    this.pickups = this.buildPickups();
    this.cars = carIds.map((id, slot) =>
      this.spawnCar(id, slot, carIds.length, builds?.[slot] ?? STANDARD_BUILD),
    );
  }

  /** Cars line up on the grid in the given order, the first one in front. */
  static async create(
    track: Track,
    carIds: readonly string[],
    seed = 1,
    builds?: readonly CarBuild[],
  ): Promise<SimulationWorld> {
    await ensureRapierInit();
    return new SimulationWorld(track, carIds, seed, builds);
  }

  /**
   * Disposes this world and returns a new one with the same track, cars and seed.
   * Rebuilding instead of resetting fields means no state can leak into the
   * next race.
   */
  restart(): SimulationWorld {
    const carIds = this.cars.map(({ id }) => id);
    this.dispose();
    return new SimulationWorld(this.track, carIds, this.seed, this.builds);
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
        .setFriction(0.05)
        .setRestitution(0.25);
      this.world.createCollider(desc, body);
    }
  }

  private sampleAtDistance(distance: number): TrackSample {
    const { samples, spacing, length } = this.track;
    const wrapped = ((distance % length) + length) % length;
    return samples[Math.floor(wrapped / spacing) % samples.length];
  }

  private isSafeRoadDistance(distance: number, jumpMargin = 16): boolean {
    const { samples, spacing, length } = this.track;
    const wrapped = ((distance % length) + length) % length;
    if (wrapped < 28 || wrapped > length - 25) return false;
    const centerIndex = Math.floor(wrapped / spacing) % samples.length;
    const radius = Math.ceil(jumpMargin / spacing);
    for (let offset = -radius; offset <= radius; offset += 1) {
      const idx = (centerIndex + offset + samples.length) % samples.length;
      if (!samples[idx].hasRoad) return false;
    }
    return true;
  }

  private buildPickups(): PickupEntity[] {
    const { length, roadHalfWidth } = this.track;
    const pickups: PickupEntity[] = [];
    let nextId = 1;

    // Place 3 rows of 3 mystery item boxes evenly along safe road stretches
    const boxStations = 3;
    const boxLaterals = [-2.6, 0, 2.6];
    for (let s = 0; s < boxStations; s += 1) {
      let dist = ((s + 0.5) / boxStations) * length;
      for (let nudge = 0; nudge < 40; nudge += 1) {
        if (this.isSafeRoadDistance(dist, 16)) break;
        dist = (dist + 6) % length;
      }
      const sample = this.sampleAtDistance(dist);
      for (const lateral of boxLaterals) {
        const pt = offsetFromCentre(sample, lateral);
        pickups.push({
          id: nextId++,
          kind: 'item-box',
          distance: dist,
          lateral,
          position: { x: pt.x, y: pt.y + 0.9, z: pt.z },
          active: true,
          respawnTicks: 0,
        });
      }
    }

    // Scatter random screws and nuts along drivable sections
    const maxLateral = Math.max(1, roadHalfWidth - 1.4);
    const chosenDistances: number[] = [];
    let attempts = 0;
    while (chosenDistances.length < SPARE_PART_COUNT && attempts < 200) {
      attempts += 1;
      const dist = this.prng.range(30, length - 28);
      if (!this.isSafeRoadDistance(dist, 10)) continue;
      const tooClose = chosenDistances.some((other) => {
        const diff = Math.abs(dist - other) % length;
        return Math.min(diff, length - diff) < 20;
      });
      if (tooClose) continue;
      chosenDistances.push(dist);
      const lateral = this.prng.range(-maxLateral, maxLateral);
      const sample = this.sampleAtDistance(dist);
      const pt = offsetFromCentre(sample, lateral);
      pickups.push({
        id: nextId++,
        kind: this.prng.next() < 0.5 ? 'screw' : 'nut',
        distance: dist,
        lateral,
        position: { x: pt.x, y: pt.y + 0.65, z: pt.z },
        active: true,
        respawnTicks: 0,
      });
    }

    return pickups;
  }

  /** The car hangs in a hand above its place on the grid. */
  private spawnCar(
    id: string,
    slot: number,
    count: number,
    build: CarBuild,
  ): CarEntity {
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
      build,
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
      hp: build.maxHp,
      wear: 0,
      heldItem: null,
      boostTicks: 0,
      shieldTicks: 0,
      stunTicks: 0,
      impactCooldownTicks: 0,
      prevUseItem: false,
      laps: new LapTracker(this.track, spot.x, spot.z),
    };
  }

  /** Moves the world by one tick; inputs go in the order of snapshot.cars. */
  step(inputs: readonly CarInput[]): WorldSnapshot {
    this.cars.forEach((car, i) => {
      if (!car.carry) this.driveCar(car, inputs[i]);
    });

    const preVels = this.cars.map(({ body }) => body.linvel());
    const intended = preVels.map((vel) => addScaled(vel, GRAVITY, FIXED_DT));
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
        this.glanceOffWall(car, preVels[i]);
        this.updateWear(car);
      }

      const { x, z } = car.body.translation();
      car.laps.update(x, z, this.getRaceTimeMs());
      if (!car.carry && this.hasFallen(car)) this.rescueCar(car);
    });

    if (this.getCountdownTicks() === 0) {
      this.updateShieldCollisions();
      this.updatePickups();
      this.updateHazards();
    }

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
      (car.isGrounded &&
        (depth > LEDGE_DEPTH || Math.abs(lateral) > this.track.roadHalfWidth))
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
    if (car.hp <= 0) {
      car.hp = car.build.maxHp;
      car.damageMask = 0;
      car.wear = 0;
      car.impactCooldownTicks = 0;
    }
    car.isGrounded = true;
    car.normal = UP;
    car.body.setEnabled(true);
    car.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  private detachRandomPart(car: CarEntity): void {
    const intact: number[] = [];
    for (let bit = 0; bit < PART_BITS; bit += 1) {
      if ((car.damageMask & (1 << bit)) === 0) intact.push(bit);
    }
    if (intact.length === 0) {
      car.wear = 1;
      return;
    }
    const chosen = intact[Math.floor(this.prng.next() * intact.length)];
    car.damageMask |= 1 << chosen;
    car.wear = 0;
  }

  private repairRandomPart(car: CarEntity): void {
    const broken: number[] = [];
    for (let bit = 0; bit < PART_BITS; bit += 1) {
      if ((car.damageMask & (1 << bit)) !== 0) broken.push(bit);
    }
    if (broken.length > 0) {
      const chosen = broken[Math.floor(this.prng.next() * broken.length)];
      car.damageMask &= ~(1 << chosen);
    }
    car.wear = 0;
  }

  /**
   * Slides cars along the barrier on angled hits instead of dead-stopping them.
   * Head-on perpendicular crashes (>= 75 deg) stay stopped so reverse recovery works.
   */
  private glanceOffWall(car: CarEntity, preVel: Vec3): void {
    if (!car.isGrounded || car.impact < 2.5) return;
    const { lateral, segment } = car.laps.position;
    if (Math.abs(lateral) < this.track.roadHalfWidth - CAR_RADIUS - 0.65) {
      return;
    }

    const preSpeed = Math.hypot(preVel.x, preVel.z);
    if (preSpeed < 4) return;

    const sample = this.track.samples[segment];
    const preForward = getForward(car.yaw, UP);
    const sign =
      preForward.x * sample.dirX + preForward.z * sample.dirZ >= 0 ? 1 : -1;
    const wallYaw = Math.atan2(-sample.dirX * sign, -sample.dirZ * sign);
    const delta = Math.atan2(
      Math.sin(wallYaw - car.yaw),
      Math.cos(wallYaw - car.yaw),
    );
    const absDelta = Math.abs(delta);
    if (absDelta <= 0.18 || absDelta >= 1.3) return;

    car.yaw += delta * 0.5;
    const keep = Math.max(0.42, Math.cos(delta) * 0.9);
    const slideSpeed = preSpeed * keep;
    const inward = Math.min(3.5, preSpeed * 0.16 * Math.abs(Math.sin(delta)));
    const side = Math.sign(lateral) || 1;
    // Right normal of the track is (-dirZ, dirX); push opposite to lateral sign
    const sepX = side * sample.dirZ * inward;
    const sepZ = -side * sample.dirX * inward;

    car.body.setLinvel(
      {
        x: sample.dirX * sign * slideSpeed + sepX,
        y: car.body.linvel().y,
        z: sample.dirZ * sign * slideSpeed + sepZ,
      },
      true,
    );
  }

  private damageCar(car: CarEntity, amount: number, popParts = 0): void {
    if (amount <= 0 || car.carry || car.shieldTicks > 0) return;
    car.hp = Math.max(0, car.hp - amount);
    for (let i = 0; i < popParts; i += 1) {
      this.detachRandomPart(car);
    }
    const minBroken = Math.min(
      PART_BITS,
      Math.floor(((car.build.maxHp - car.hp) / car.build.maxHp) * PART_BITS),
    );
    while (countBrokenParts(car.damageMask) < minBroken) {
      this.detachRandomPart(car);
    }
    if (car.hp <= 0) {
      car.damageMask = (1 << PART_BITS) - 1;
      this.rescueCar(car);
    }
  }

  private updateWear(car: CarEntity): void {
    if (
      this.getCountdownTicks() > 0 ||
      car.carry ||
      car.laps.lapTimesMs.length >= this.track.laps
    ) {
      return;
    }
    const vel = car.body.linvel();
    const speed = Math.hypot(vel.x, vel.z);
    if (car.build.wearPerSecond > 0 && speed > 5) {
      car.wear += car.build.wearPerSecond * FIXED_DT;
      car.hp = Math.max(0, car.hp - car.build.wearPerSecond * 8 * FIXED_DT);
    }
    if (
      car.impact > car.build.impactWearThreshold &&
      car.shieldTicks === 0 &&
      car.impactCooldownTicks === 0
    ) {
      const over = car.impact - car.build.impactWearThreshold;
      const impactHp = Math.min(
        MAX_IMPACT_HP,
        over * car.build.impactWearScale * IMPACT_HP_MULTIPLIER,
      );
      if (impactHp >= 1) {
        car.wear += Math.min(MAX_IMPACT_WEAR, over * car.build.impactWearScale);
        car.impactCooldownTicks = IMPACT_COOLDOWN_TICKS;
        this.damageCar(car, impactHp);
        if (car.carry) return;
      }
    }
    if (car.wear >= 1) {
      this.detachRandomPart(car);
    }
    if (car.hp <= 0) {
      car.damageMask = (1 << PART_BITS) - 1;
      this.rescueCar(car);
    }
  }

  private rollItem(car: CarEntity): ItemKind {
    const broken = countBrokenParts(car.damageMask);
    const r = this.prng.next();
    if (broken >= 2 && r < 0.3) return 'magnet-wrench';
    if (r < 0.24) return 'marble';
    if (r < 0.46) return 'homing-marble';
    if (r < 0.68) return 'lego';
    if (r < 0.88) return 'spring-boost';
    return 'magnet-wrench';
  }

  private updateShieldCollisions(): void {
    for (let i = 0; i < this.cars.length; i += 1) {
      const a = this.cars[i];
      if (a.shieldTicks <= 0 || a.impact <= 2) continue;
      const posA = a.body.translation();
      for (let j = 0; j < this.cars.length; j += 1) {
        if (i === j) continue;
        const b = this.cars[j];
        if (b.carry || b.shieldTicks > 0 || b.stunTicks > 0) continue;
        const posB = b.body.translation();
        if (Math.hypot(posA.x - posB.x, posA.z - posB.z) < 2.6) {
          b.stunTicks = 35;
          this.damageCar(b, 12, 1);
        }
      }
    }
  }

  private updatePickups(): void {
    const { roadHalfWidth } = this.track;
    const maxLateral = Math.max(1, roadHalfWidth - 1.4);

    for (const pickup of this.pickups) {
      if (!pickup.active) {
        pickup.respawnTicks -= 1;
        if (pickup.respawnTicks <= 0) {
          pickup.active = true;
          if (pickup.kind !== 'item-box') {
            pickup.lateral = this.prng.range(-maxLateral, maxLateral);
            const pt = offsetFromCentre(
              this.sampleAtDistance(pickup.distance),
              pickup.lateral,
            );
            pickup.position = { x: pt.x, y: pt.y + 0.65, z: pt.z };
          }
        }
        continue;
      }

      if (pickup.kind === 'item-box') continue;

      for (const car of this.cars) {
        if (car.carry) continue;
        const pos = car.body.translation();
        const dx = pos.x - pickup.position.x;
        const dz = pos.z - pickup.position.z;
        const dy = Math.abs(pos.y - CAR_RADIUS - (pickup.position.y - 0.65));
        if (
          dx * dx + dz * dz <= PICKUP_RADIUS * PICKUP_RADIUS &&
          dy <= PICKUP_HEIGHT
        ) {
          pickup.active = false;
          pickup.respawnTicks = PART_RESPAWN_TICKS;
          car.hp = Math.min(car.build.maxHp, car.hp + 25);
          this.repairRandomPart(car);
          car.boostTicks = Math.max(car.boostTicks, MINI_BOOST_TICKS);
          break;
        }
      }
    }

    for (const car of this.cars) {
      if (car.carry || car.heldItem !== null) continue;
      const pos = car.body.translation();
      let bestBox: PickupEntity | null = null;
      let bestDistSq = PICKUP_RADIUS * PICKUP_RADIUS;

      for (const pickup of this.pickups) {
        if (!pickup.active || pickup.kind !== 'item-box') continue;
        const dx = pos.x - pickup.position.x;
        const dz = pos.z - pickup.position.z;
        const dy = Math.abs(pos.y - CAR_RADIUS - (pickup.position.y - 0.9));
        const distSq = dx * dx + dz * dz;
        if (distSq <= bestDistSq && dy <= PICKUP_HEIGHT) {
          bestDistSq = distSq;
          bestBox = pickup;
        }
      }

      if (bestBox) {
        bestBox.active = false;
        bestBox.respawnTicks = ITEM_BOX_RESPAWN_TICKS;
        car.heldItem = this.rollItem(car);
      }
    }
  }

  private triggerItem(car: CarEntity, ownerIndex: number): void {
    const item = car.heldItem;
    if (!item) return;
    car.heldItem = null;

    if (item === 'spring-boost') {
      car.boostTicks = Math.max(
        car.boostTicks,
        Math.round(SPRING_BOOST_TICKS * car.build.boostScale),
      );
      return;
    }
    if (item === 'magnet-wrench') {
      car.hp = car.build.maxHp;
      car.damageMask = 0;
      car.wear = 0;
      car.boostTicks = Math.max(
        car.boostTicks,
        Math.round(WRENCH_BOOST_TICKS * car.build.boostScale),
      );
      car.shieldTicks = Math.max(car.shieldTicks, WRENCH_SHIELD_TICKS);
      return;
    }

    const { length } = this.track;
    const isBehind = item === 'lego';
    const offsetDist = isBehind ? -2.6 : 2.4;
    const distance =
      (((car.laps.position.distance + offsetDist) % length) + length) % length;
    const sample = this.sampleAtDistance(distance);
    const pt = offsetFromCentre(sample, car.laps.position.lateral);
    this.hazards.push({
      id: this.nextHazardId++,
      kind: item,
      ownerIndex,
      distance,
      lateral: car.laps.position.lateral,
      position: { x: pt.x, y: pt.y + (isBehind ? 0.35 : 0.55), z: pt.z },
      yaw: getYaw(sample),
      lifeTicks: isBehind ? LEGO_LIFETIME : MARBLE_LIFETIME,
      safeTicks: 30,
    });
  }

  private updateHazards(): void {
    const { length, roadHalfWidth } = this.track;
    for (let h = this.hazards.length - 1; h >= 0; h -= 1) {
      const hazard = this.hazards[h];
      hazard.lifeTicks -= 1;
      if (hazard.safeTicks > 0) hazard.safeTicks -= 1;
      if (hazard.lifeTicks <= 0) {
        this.hazards.splice(h, 1);
        continue;
      }

      if (hazard.kind === 'marble' || hazard.kind === 'homing-marble') {
        hazard.distance = (hazard.distance + MARBLE_SPEED * FIXED_DT) % length;
        if (hazard.kind === 'homing-marble') {
          let bestAhead = HOMING_RANGE;
          let targetLateral = hazard.lateral;
          for (let i = 0; i < this.cars.length; i += 1) {
            const other = this.cars[i];
            if (
              other.carry ||
              (i === hazard.ownerIndex && hazard.safeTicks > 0)
            ) {
              continue;
            }
            const ahead =
              (((other.laps.position.distance - hazard.distance) % length) +
                length) %
              length;
            if (ahead > 0 && ahead < bestAhead) {
              bestAhead = ahead;
              targetLateral = other.laps.position.lateral;
            }
          }
          const delta = targetLateral - hazard.lateral;
          hazard.lateral += Math.max(
            -HOMING_LATERAL_STEP,
            Math.min(HOMING_LATERAL_STEP, delta),
          );
          hazard.lateral = Math.max(
            -roadHalfWidth + 0.6,
            Math.min(roadHalfWidth - 0.6, hazard.lateral),
          );
        }
        const sample = this.sampleAtDistance(hazard.distance);
        const pt = offsetFromCentre(sample, hazard.lateral);
        hazard.position = { x: pt.x, y: pt.y + 0.55, z: pt.z };
        hazard.yaw = getYaw(sample);
      }

      let hit = false;
      for (let i = 0; i < this.cars.length; i += 1) {
        if (i === hazard.ownerIndex && hazard.safeTicks > 0) continue;
        const car = this.cars[i];
        if (car.carry) continue;
        const pos = car.body.translation();
        const dx = pos.x - hazard.position.x;
        const dz = pos.z - hazard.position.z;
        const dy = Math.abs(pos.y - CAR_RADIUS - (hazard.position.y - 0.4));
        if (dx * dx + dz * dz <= HAZARD_RADIUS * HAZARD_RADIUS && dy <= 2.2) {
          hit = true;
          if (car.shieldTicks <= 0) {
            car.stunTicks = STUN_TICKS;
            const vel = car.body.linvel();
            car.body.setLinvel(
              { x: vel.x * 0.45, y: vel.y, z: vel.z * 0.45 },
              true,
            );
            this.damageCar(car, 16, 1);
          }
          break;
        }
      }
      if (hit) this.hazards.splice(h, 1);
    }
  }

  private isOnBoostPad(car: CarEntity): boolean {
    const { length } = this.track;
    const { distance, lateral } = car.laps.position;
    for (const pad of this.track.boostPads) {
      const along = (((distance - pad.distance) % length) + length) % length;
      if (
        along <= pad.length &&
        Math.abs(lateral - pad.lateral) <= pad.halfWidth + 0.5
      ) {
        return true;
      }
    }
    return false;
  }

  private driveCar(car: CarEntity, input: CarInput): void {
    const isRaceRunning = this.getCountdownTicks() === 0;
    const usePressed = Boolean(input.useItem);
    const useTriggered = usePressed && !car.prevUseItem;
    car.prevUseItem = usePressed;

    if (car.shieldTicks > 0) car.shieldTicks -= 1;
    if (car.impactCooldownTicks > 0) car.impactCooldownTicks -= 1;

    if (useTriggered && isRaceRunning && car.heldItem && car.stunTicks === 0) {
      const ownerIndex = this.cars.indexOf(car);
      this.triggerItem(car, ownerIndex);
    }

    // The engine is cut on the grid; steering stays live
    const clampedThrottle = isRaceRunning
      ? Math.max(-1, Math.min(1, input.throttle))
      : 0;
    const clampedSteer = Math.max(-1, Math.min(1, input.steer));
    car.steer = clampedSteer;

    // Everything happens in the plane of the road: yaw = 0 faces -Z
    const vel = car.body.linvel();
    let forward = getForward(car.yaw, car.normal);
    let forwardSpeed = dot(vel, forward);
    let lateralSpeed = dot(vel, cross(forward, car.normal));

    const broken = countBrokenParts(car.damageMask);
    const normalMax = Math.max(
      19,
      car.build.maxSpeed - broken * car.build.partSpeedPenalty,
    );

    if (car.stunTicks > 0) {
      car.stunTicks -= 1;
      car.isDrifting = false;
      if (car.isGrounded) {
        car.yaw += 0.24;
        forward = getForward(car.yaw, car.normal);
        forwardSpeed *= 0.92;
        lateralSpeed *= 0.85;
        const along = addScaled({ x: 0, y: 0, z: 0 }, forward, forwardSpeed);
        const across = cross(forward, car.normal);
        const next = addScaled(
          addScaled(along, across, lateralSpeed),
          car.normal,
          dot(vel, car.normal),
        );
        car.body.setLinvel({ ...next, y: this.stickToRoad(car, next) }, true);
      }
      this.orientBumper(car, forward);
      return;
    }

    if (
      isRaceRunning &&
      car.isGrounded &&
      forwardSpeed >= 12 &&
      this.isOnBoostPad(car)
    ) {
      car.boostTicks = Math.max(
        car.boostTicks,
        Math.round(BOOST_PAD_TICKS * car.build.boostScale),
      );
    }

    const canDrift =
      input.drift && car.isGrounded && Math.abs(forwardSpeed) > 6;
    car.isDrifting = canDrift;

    if (car.isGrounded) {
      const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 7);
      const directionSign = forwardSpeed >= -0.5 ? 1 : -1;
      const turnRate = canDrift
        ? car.build.turnRate * DRIFT_TURN_BONUS
        : car.build.turnRate;
      const wobble =
        broken >= 3 ? Math.sin(this.tick * 0.25) * 0.08 * (broken - 2) : 0;
      car.yaw -=
        (clampedSteer + wobble) *
        turnRate *
        speedFactor *
        directionSign *
        FIXED_DT;
      forward = getForward(car.yaw, car.normal);

      if (car.boostTicks > 0) {
        car.boostTicks -= 1;
        const boostMax = normalMax + BOOST_BONUS_SPEED;
        forwardSpeed = Math.min(
          boostMax,
          forwardSpeed + BOOST_ACCELERATION * FIXED_DT,
        );
      } else {
        if (clampedThrottle > 0) {
          if (forwardSpeed < normalMax) {
            forwardSpeed = Math.min(
              normalMax,
              forwardSpeed +
                clampedThrottle * car.build.acceleration * FIXED_DT,
            );
          } else {
            // Let post-boost speed bleed off smoothly over jumps
            forwardSpeed *= Math.max(0, 1 - COAST_DRAG * FIXED_DT);
          }
        } else if (clampedThrottle < 0) {
          const accel =
            forwardSpeed > 0.5 ? BRAKE_DECELERATION : ACCELERATION * 0.7;
          forwardSpeed += clampedThrottle * accel * FIXED_DT;
        } else {
          forwardSpeed *= Math.max(0, 1 - COAST_DRAG * FIXED_DT);
        }
        forwardSpeed = Math.max(-MAX_REVERSE_SPEED, forwardSpeed);
      }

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
    } else if (car.boostTicks > 0) {
      car.boostTicks -= 1;
    }

    this.orientBumper(car, forward);
  }

  private orientBumper(car: CarEntity, forward: Vec3): void {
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
        hp: Math.ceil(car.hp),
        maxHp: car.build.maxHp,
        heldItem: car.heldItem,
        isBoosting: car.boostTicks > 0,
        isStunned: car.stunTicks > 0,
        wear: car.wear,
        progress: car.laps.progress,
        lateral: car.laps.position.lateral,
        place: order.indexOf(car) + 1,
        lapTimesMs: car.laps.lapTimesMs,
        isWrongWay: car.laps.isWrongWay,
      };
    });

    const pickups: PickupSnapshot[] = this.pickups.map(
      ({ id, kind, position, active }) => ({ id, kind, position, active }),
    );
    const hazards: HazardSnapshot[] = this.hazards.map(
      ({ id, kind, position, yaw }) => ({ id, kind, position, yaw }),
    );

    return {
      tick: this.tick,
      race: {
        totalLaps: this.track.laps,
        countdownTicks: this.getCountdownTicks(),
        timeMs: this.getRaceTimeMs(),
      },
      cars,
      pickups,
      hazards,
    };
  }

  dispose(): void {
    this.world.free();
  }
}
