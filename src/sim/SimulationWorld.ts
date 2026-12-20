import RAPIER from '@dimforge/rapier3d-compat';
import { createPrng, type Prng } from './prng';
import {
  type CarSnapshot,
  FIXED_DT,
  PLAYER_CAR_ID,
  type WorldSnapshot,
} from './types';

let rapierInitPromise: Promise<void> | null = null;

export function ensureRapierInit(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

const ARENA_HALF_SIZE = 60;
const WALL_HEIGHT = 2.5;
const WALL_THICKNESS = 1;
const CAR_RADIUS = 0.7;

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

interface CarEntity {
  id: string;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  yaw: number;
  steer: number;
  isDrifting: boolean;
  isGrounded: boolean;
  damageMask: number;
}

export class SimulationWorld {
  readonly prng: Prng;
  private readonly world: RAPIER.World;
  private readonly playerCar: CarEntity;
  private readonly groundRay: RAPIER.Ray;
  private tick = 0;

  private constructor(seed: number) {
    this.prng = createPrng(seed);
    this.world = new RAPIER.World(GRAVITY);
    this.groundRay = new RAPIER.Ray(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: -1, z: 0 },
    );
    this.buildArena();
    this.playerCar = this.spawnCar(PLAYER_CAR_ID, 0, CAR_RADIUS + 0.05, 0);
  }

  static async create(seed = 1): Promise<SimulationWorld> {
    await ensureRapierInit();
    return new SimulationWorld(seed);
  }

  private buildArena(): void {
    const floorBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const floorCollider = RAPIER.ColliderDesc.cuboid(
      ARENA_HALF_SIZE,
      0.5,
      ARENA_HALF_SIZE,
    )
      .setTranslation(0, -0.5, 0)
      .setFriction(0.1)
      .setRestitution(0);
    this.world.createCollider(floorCollider, floorBody);

    const wallSpecs: readonly [
      number,
      number,
      number,
      number,
      number,
      number,
    ][] = [
      [
        ARENA_HALF_SIZE,
        WALL_HEIGHT * 0.5,
        WALL_THICKNESS * 0.5,
        0,
        WALL_HEIGHT * 0.5,
        -ARENA_HALF_SIZE,
      ],
      [
        ARENA_HALF_SIZE,
        WALL_HEIGHT * 0.5,
        WALL_THICKNESS * 0.5,
        0,
        WALL_HEIGHT * 0.5,
        ARENA_HALF_SIZE,
      ],
      [
        WALL_THICKNESS * 0.5,
        WALL_HEIGHT * 0.5,
        ARENA_HALF_SIZE,
        -ARENA_HALF_SIZE,
        WALL_HEIGHT * 0.5,
        0,
      ],
      [
        WALL_THICKNESS * 0.5,
        WALL_HEIGHT * 0.5,
        ARENA_HALF_SIZE,
        ARENA_HALF_SIZE,
        WALL_HEIGHT * 0.5,
        0,
      ],
    ];

    for (const [hx, hy, hz, tx, ty, tz] of wallSpecs) {
      const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(tx, ty, tz)
        .setRestitution(0.35)
        .setFriction(0.2);
      this.world.createCollider(desc, floorBody);
    }
  }

  private spawnCar(id: string, x: number, y: number, z: number): CarEntity {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .lockRotations()
      .setLinearDamping(0.25)
      .setCanSleep(false);
    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.ball(CAR_RADIUS)
      .setFriction(0)
      .setRestitution(0.15)
      .setMass(120);
    const collider = this.world.createCollider(colliderDesc, body);

    return {
      id,
      body,
      collider,
      yaw: 0,
      steer: 0,
      isDrifting: false,
      isGrounded: true,
      damageMask: 0,
    };
  }

  step(input: {
    throttle: number;
    steer: number;
    drift: boolean;
  }): WorldSnapshot {
    const car = this.playerCar;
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
      undefined,
      car.collider,
    );
    car.isGrounded = hit !== null;

    const clampedThrottle = Math.max(-1, Math.min(1, input.throttle));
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

    this.world.timestep = FIXED_DT;
    this.world.step();
    this.tick += 1;

    return this.getSnapshot();
  }

  getTick(): number {
    return this.tick;
  }

  getSnapshot(): WorldSnapshot {
    const car = this.playerCar;
    const pos = car.body.translation();
    const vel = car.body.linvel();
    const speed = Math.hypot(vel.x, vel.z);

    const carSnapshot: CarSnapshot = {
      id: car.id,
      position: { x: pos.x, y: pos.y - CAR_RADIUS, z: pos.z },
      yaw: car.yaw,
      speed,
      steer: car.steer,
      isDrifting: car.isDrifting,
      isGrounded: car.isGrounded,
      damageMask: car.damageMask,
    };

    return {
      tick: this.tick,
      cars: [carSnapshot],
    };
  }

  dispose(): void {
    this.world.free();
  }
}
