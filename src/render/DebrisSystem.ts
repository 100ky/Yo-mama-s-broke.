import * as THREE from 'three';
import type { Vec3 } from '../sim/types';

interface DebrisSlot {
  readonly mesh: THREE.Mesh;
  readonly velocity: THREE.Vector3;
  readonly spin: THREE.Vector3;
  groundY: number;
  age: number;
  active: boolean;
}

const POOL_SIZE = 16;
const MAX_AGE = 3.5;
const GRAVITY = 24;

/** Local cosmetic pool for detached toy parts that bounce along the road. */
export class DebrisSystem {
  readonly root = new THREE.Group();
  private readonly slots: DebrisSlot[] = [];
  private readonly worldPos = new THREE.Vector3();
  private readonly worldQuat = new THREE.Quaternion();
  private readonly fallbackGeometry = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  private readonly fallbackMaterial = new THREE.MeshBasicMaterial();
  private nextSlot = 0;

  constructor() {
    this.root.name = 'debris_pool';
    for (let i = 0; i < POOL_SIZE; i += 1) {
      const mesh = new THREE.Mesh(this.fallbackGeometry, this.fallbackMaterial);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.root.add(mesh);
      this.slots.push({
        mesh,
        velocity: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        groundY: 0,
        age: 0,
        active: false,
      });
    }
  }

  spawn(part: THREE.Mesh, carVelocity: Vec3, groundY: number): void {
    const slot = this.slots[this.nextSlot];
    this.nextSlot = (this.nextSlot + 1) % POOL_SIZE;

    part.updateWorldMatrix(true, false);
    part.getWorldPosition(this.worldPos);
    part.getWorldQuaternion(this.worldQuat);

    slot.mesh.geometry = part.geometry;
    slot.mesh.material = part.material;
    slot.mesh.position.copy(this.worldPos);
    slot.mesh.quaternion.copy(this.worldQuat);
    slot.mesh.scale.set(1, 1, 1);
    slot.mesh.visible = true;

    const side = this.nextSlot % 2 === 0 ? 1 : -1;
    slot.velocity.set(
      carVelocity.x * 0.35 + side * (2.5 + (this.nextSlot % 3)),
      7 + (this.nextSlot % 4) * 1.1,
      carVelocity.z * 0.35 - side * 1.5,
    );
    slot.spin.set(side * 6, 4.5, -side * 7);
    slot.groundY = groundY;
    slot.age = 0;
    slot.active = true;
  }

  update(dt: number): void {
    for (const slot of this.slots) {
      if (!slot.active) continue;
      slot.age += dt;
      if (slot.age >= MAX_AGE) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }

      slot.velocity.y -= GRAVITY * dt;
      slot.mesh.position.addScaledVector(slot.velocity, dt);
      if (slot.mesh.position.y < slot.groundY + 0.15) {
        slot.mesh.position.y = slot.groundY + 0.15;
        slot.velocity.y = Math.abs(slot.velocity.y) * 0.42;
        slot.velocity.x *= 0.72;
        slot.velocity.z *= 0.72;
        slot.spin.multiplyScalar(0.75);
      }
      slot.mesh.rotation.x += slot.spin.x * dt;
      slot.mesh.rotation.y += slot.spin.y * dt;
      slot.mesh.rotation.z += slot.spin.z * dt;

      if (slot.age > MAX_AGE - 0.6) {
        const s = Math.max(0.01, (MAX_AGE - slot.age) / 0.6);
        slot.mesh.scale.setScalar(s);
      }
    }
  }

  reset(): void {
    for (const slot of this.slots) {
      slot.active = false;
      slot.mesh.visible = false;
      slot.age = 0;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.fallbackGeometry.dispose();
    this.fallbackMaterial.dispose();
  }
}
