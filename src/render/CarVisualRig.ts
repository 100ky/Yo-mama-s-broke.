import * as THREE from 'three';
import type { CarSnapshot } from '../sim/types';
import { SceneryBatch } from './SceneryBatch';

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Racing toy that follows one simulated car. Subclasses put the parts together
 * and move them. All nodes keep uniform (1, 1, 1) scale, so scene.attach() works
 * cleanly for future debris detachment.
 */
export abstract class CarVisualRig {
  readonly root = new THREE.Group();
  /** Leans in bends; wheels belong directly to the root. */
  protected readonly bodyTilt = new THREE.Group();
  private readonly material: THREE.MeshStandardMaterial;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  /** All parts share the material; the rig disposes it with its texture. */
  constructor(material: THREE.MeshStandardMaterial) {
    this.material = material;
    this.root.name = 'car_root';
    this.bodyTilt.name = 'car_body_tilt';
    this.root.add(this.bodyTilt);
  }

  /** Moves the parts; `driven` is the distance from the start line [m]. */
  protected abstract animate(driven: number, car: CarSnapshot): void;

  protected buildGeometry(
    fill: (batch: SceneryBatch) => void,
  ): THREE.BufferGeometry {
    const batch = new SceneryBatch();
    fill(batch);
    const geometry = batch.build();
    this.ownedGeometries.push(geometry);
    return geometry;
  }

  protected addPart(
    name: string,
    geometry: THREE.BufferGeometry,
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh {
    const part = new THREE.Mesh(geometry, this.material);
    part.name = name;
    part.position.set(x, y, z);
    part.castShadow = true;
    part.receiveShadow = true;
    parent.add(part);
    return part;
  }

  syncFromSnapshot(prev: CarSnapshot, curr: CarSnapshot, alpha: number): void {
    const x = prev.position.x + (curr.position.x - prev.position.x) * alpha;
    const y = prev.position.y + (curr.position.y - prev.position.y) * alpha;
    const z = prev.position.z + (curr.position.z - prev.position.z) * alpha;
    const yaw = lerpAngle(prev.yaw, curr.yaw, alpha);

    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;

    const targetRoll = curr.steer * (curr.isDrifting ? 0.14 : 0.08);
    this.bodyTilt.rotation.z += (targetRoll - this.bodyTilt.rotation.z) * 0.2;

    this.animate(prev.progress + (curr.progress - prev.progress) * alpha, curr);
  }

  dispose(): void {
    for (const geometry of this.ownedGeometries) {
      geometry.dispose();
    }
    this.material.map?.dispose();
    this.material.dispose();
  }
}
