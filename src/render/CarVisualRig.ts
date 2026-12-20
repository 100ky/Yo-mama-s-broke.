import * as THREE from 'three';
import type { CarSnapshot } from '../sim/types';

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Procedural low-poly modular toy car.
 * All nodes keep uniform (1, 1, 1) scale so scene.attach() works cleanly for future debris detachment.
 */
export class CarVisualRig {
  readonly root = new THREE.Group();
  private readonly bodyTilt = new THREE.Group();
  private readonly frontLeftWheel: THREE.Mesh;
  private readonly frontRightWheel: THREE.Mesh;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  constructor(bodyColor = 0xe11d48) {
    this.root.name = 'car_root';
    this.bodyTilt.name = 'car_body_tilt';
    this.root.add(this.bodyTilt);

    const paintMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.35,
      metalness: 0.1,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.7,
      metalness: 0.1,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.15,
      metalness: 0.3,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.4,
      metalness: 0.1,
    });
    this.ownedMaterials.push(paintMat, trimMat, glassMat, accentMat);

    const chassisGeo = new THREE.BoxGeometry(1.45, 0.46, 2.55);
    this.ownedGeometries.push(chassisGeo);
    const chassis = new THREE.Mesh(chassisGeo, paintMat);
    chassis.name = 'chassis';
    chassis.position.set(0, 0.46, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.bodyTilt.add(chassis);

    const cabinGeo = new THREE.BoxGeometry(1.18, 0.42, 1.25);
    this.ownedGeometries.push(cabinGeo);
    const cabin = new THREE.Mesh(cabinGeo, glassMat);
    cabin.name = 'cabin';
    cabin.position.set(0, 0.86, 0.12);
    cabin.castShadow = true;
    this.bodyTilt.add(cabin);

    const bumperGeo = new THREE.BoxGeometry(1.52, 0.2, 0.26);
    this.ownedGeometries.push(bumperGeo);
    const frontBumper = new THREE.Mesh(bumperGeo, trimMat);
    frontBumper.name = 'bumper_front';
    frontBumper.position.set(0, 0.3, -1.26);
    frontBumper.castShadow = true;
    this.bodyTilt.add(frontBumper);

    const rearBumper = new THREE.Mesh(bumperGeo, trimMat);
    rearBumper.name = 'bumper_rear';
    rearBumper.position.set(0, 0.3, 1.26);
    rearBumper.castShadow = true;
    this.bodyTilt.add(rearBumper);

    const spoilerGeo = new THREE.BoxGeometry(1.45, 0.1, 0.34);
    this.ownedGeometries.push(spoilerGeo);
    const spoiler = new THREE.Mesh(spoilerGeo, accentMat);
    spoiler.name = 'spoiler';
    spoiler.position.set(0, 0.9, 1.1);
    spoiler.castShadow = true;
    this.bodyTilt.add(spoiler);

    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    this.ownedGeometries.push(wheelGeo);

    const wheelPositions: readonly [string, number, number, number][] = [
      ['wheel_fl', -0.78, 0.32, -0.82],
      ['wheel_fr', 0.78, 0.32, -0.82],
      ['wheel_rl', -0.78, 0.32, 0.82],
      ['wheel_rr', 0.78, 0.32, 0.82],
    ];

    const wheels: Record<string, THREE.Mesh> = {};
    for (const [name, x, y, z] of wheelPositions) {
      const wheel = new THREE.Mesh(wheelGeo, trimMat);
      wheel.name = name;
      wheel.position.set(x, y, z);
      wheel.castShadow = true;
      this.root.add(wheel);
      wheels[name] = wheel;
    }

    this.frontLeftWheel = wheels.wheel_fl;
    this.frontRightWheel = wheels.wheel_fr;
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

    const wheelAngle = -curr.steer * 0.45;
    this.frontLeftWheel.rotation.y = wheelAngle;
    this.frontRightWheel.rotation.y = wheelAngle;
  }

  dispose(): void {
    for (const geometry of this.ownedGeometries) {
      geometry.dispose();
    }
    for (const material of this.ownedMaterials) {
      material.dispose();
    }
  }
}
