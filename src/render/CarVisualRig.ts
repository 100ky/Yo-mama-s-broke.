import * as THREE from 'three';
import type { CarSnapshot, Vec3 } from '../sim/types';
import type { DebrisSystem } from './DebrisSystem';
import { SceneryBatch } from './SceneryBatch';
import { disposeTexture } from './textures';
import { addWindUpKey } from './toys/shapes';

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/** How far the wind-up key turns while the toy drives one metre [rad]. */
const KEY_TURN = 0.35;
/** Toys nearer than this to the camera let the view through [m]. */
const GHOST_DISTANCE = 3.6;
const SOLID_DISTANCE = 5.4;
const GHOST_OPACITY = 0.2;

/**
 * Racing toy that follows one simulated car. Subclasses put the parts together
 * and move them. All nodes keep uniform (1, 1, 1) scale, so scene.attach() works
 * cleanly for future debris detachment.
 */
export abstract class CarVisualRig {
  /** Wind-up key (only on toys with a spring key), or null. */
  abstract readonly key: THREE.Object3D | null;
  /** Where a child's hand reaches during the 3-2-1 start countdown. */
  abstract readonly starter: THREE.Object3D;
  /** How the toy gets started on the grid. */
  abstract readonly starterKind: 'key' | 'switch' | 'steam';
  /** Where a hand that carries the toy has its palm [m above the ground]. */
  abstract readonly gripHeight: number;
  readonly root = new THREE.Group();
  /** Unit vectors of the drawn pose: out of the bonnet and out of the roof. */
  readonly forward = new THREE.Vector3(0, 0, -1);
  readonly up = new THREE.Vector3(0, 1, 0);
  yaw = 0;
  /** Extra turn of the key while a hand winds the toy up [rad]. */
  windUp = 0;
  /** Leans in bends; wheels belong directly to the root. */
  protected readonly bodyTilt = new THREE.Group();
  private readonly detachableParts: THREE.Mesh[] = [];
  private lastDamageMask = 0;
  private rattleTime = 0;
  private readonly debrisVelocity: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly material: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly nextUp = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();

  /** All parts share the material; the rig disposes it with its texture. */
  constructor(material: THREE.MeshStandardMaterial) {
    this.material = material;
    // From the start, because a change would compile another shader in a race
    this.material.transparent = true;
    this.root.name = 'car_root';
    this.bodyTilt.name = 'car_body_tilt';
    this.root.add(this.bodyTilt);
  }

  /** Registers a mesh as detachable (bits 0..3 of CarSnapshot.damageMask). */
  protected registerDetachable(mesh: THREE.Mesh): void {
    this.detachableParts.push(mesh);
  }

  /** Restores all detached parts (used when restarting or showing in menu). */
  resetDamage(): void {
    this.lastDamageMask = 0;
    for (const part of this.detachableParts) {
      part.visible = true;
    }
  }

  /** Moves the parts; `driven` is the distance from the start line [m]. */
  protected abstract animate(
    driven: number,
    car: CarSnapshot,
    dt: number,
  ): void;

  protected buildGeometry(
    fill: (batch: SceneryBatch) => void,
  ): THREE.BufferGeometry {
    const batch = new SceneryBatch();
    fill(batch);
    const geometry = batch.build();
    this.ownedGeometries.push(geometry);
    return geometry;
  }

  /** Small parts in the shadow of the body do not have to cast their own. */
  protected addPart(
    name: string,
    geometry: THREE.BufferGeometry,
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    castShadow = true,
  ): THREE.Mesh {
    const part = new THREE.Mesh(geometry, this.material);
    part.name = name;
    part.position.set(x, y, z);
    part.castShadow = castShadow;
    part.receiveShadow = true;
    parent.add(part);
    return part;
  }

  protected createKey(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh {
    const geometry = this.buildGeometry(addWindUpKey);
    return this.addPart('key', geometry, parent, x, y, z, false);
  }

  syncFromSnapshot(
    prev: CarSnapshot,
    curr: CarSnapshot,
    alpha: number,
    dt: number,
    debris?: DebrisSystem,
  ): void {
    const x = prev.position.x + (curr.position.x - prev.position.x) * alpha;
    const y = prev.position.y + (curr.position.y - prev.position.y) * alpha;
    const z = prev.position.z + (curr.position.z - prev.position.z) * alpha;
    this.root.position.set(x, y, z);

    this.yaw = lerpAngle(prev.yaw, curr.yaw, alpha);
    this.up.copy(prev.up).lerp(this.nextUp.copy(curr.up), alpha).normalize();
    this.turnRoot();

    this.rattleTime += dt;
    const rattle =
      curr.damageMask !== 0 && curr.speed > 3
        ? Math.sin(this.rattleTime * 34) * 0.055
        : 0;
    const targetRoll = curr.steer * (curr.isDrifting ? 0.14 : 0.08) + rattle;
    this.bodyTilt.rotation.z +=
      (targetRoll - this.bodyTilt.rotation.z) * (1 - Math.exp(-12 * dt));

    if (curr.damageMask !== this.lastDamageMask) {
      this.debrisVelocity.x = -Math.sin(this.yaw) * curr.speed;
      this.debrisVelocity.y = 0;
      this.debrisVelocity.z = -Math.cos(this.yaw) * curr.speed;
      for (let bit = 0; bit < this.detachableParts.length; bit += 1) {
        const flag = 1 << bit;
        const isMissing = (curr.damageMask & flag) !== 0;
        const wasMissing = (this.lastDamageMask & flag) !== 0;
        const part = this.detachableParts[bit];
        if (isMissing && !wasMissing && debris) {
          debris.spawn(part, this.debrisVelocity, curr.position.y);
        }
        part.visible = !isMissing;
      }
      this.lastDamageMask = curr.damageMask;
    }

    const driven = prev.progress + (curr.progress - prev.progress) * alpha;
    this.run(driven, curr, dt);
  }

  /** Stands level somewhere off the road and runs on the spot, for the menu. */
  show(
    position: THREE.Vector3,
    yaw: number,
    driven: number,
    car: CarSnapshot,
    dt = 1 / 60,
  ): void {
    this.resetDamage();
    this.root.position.copy(position);
    this.yaw = yaw;
    this.up.set(0, 1, 0);
    this.turnRoot();
    this.bodyTilt.rotation.z = 0;
    this.run(driven, car, dt);
  }

  private turnRoot(): void {
    this.forward
      .set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
      .projectOnPlane(this.up)
      .normalize();
    this.right.crossVectors(this.forward, this.up);
    this.back.copy(this.forward).negate();
    this.basis.makeBasis(this.right, this.up, this.back);
    this.root.quaternion.setFromRotationMatrix(this.basis);
  }

  private run(driven: number, car: CarSnapshot, dt: number): void {
    if (this.key) {
      this.key.rotation.z = this.windUp - driven * KEY_TURN;
    }
    this.animate(driven, car, dt);
  }

  /** Becomes a ghost right in front of the camera, so that it hides nothing. */
  fadeNear(camera: THREE.Vector3): void {
    const distance = camera.distanceTo(this.root.position);
    this.material.opacity = THREE.MathUtils.lerp(
      GHOST_OPACITY,
      1,
      THREE.MathUtils.smoothstep(distance, GHOST_DISTANCE, SOLID_DISTANCE),
    );
  }

  dispose(): void {
    for (const geometry of this.ownedGeometries) {
      geometry.dispose();
    }
    if (this.material.map) disposeTexture(this.material.map);
    this.material.dispose();
  }
}
