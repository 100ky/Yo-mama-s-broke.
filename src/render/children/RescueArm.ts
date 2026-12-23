import * as THREE from 'three';
import type { CarVisualRig } from '../CarVisualRig';
import { Arm, HOLDING_HAND, OPEN_HAND } from './Arm';
import { disposePuppet, PuppetBuilder } from './PuppetBuilder';

const SKIN = new THREE.Color(0xf0b48c);
const SLEEVE = new THREE.Color(0xc4562a);
/** The hand grabs quickly and leaves without hurry [1/s]. */
const GRAB_RATE = 16;
const LEAVE_RATE = 5;
/** Height from which the hand comes [m above the car]. */
const REACH = 16;

/** Arm out of nowhere that puts a fallen toy back on the track. */
export class RescueArm {
  readonly mesh: THREE.SkinnedMesh;
  private readonly arm: Arm;
  /** 0 out of sight, 1 on the toy. */
  private hold = 0;
  /** Where the toy was let go. */
  private readonly anchor = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly axisX = new THREE.Vector3();
  private readonly axisY = new THREE.Vector3();
  private readonly axisZ = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();

  constructor() {
    const puppet = new PuppetBuilder();
    this.arm = new Arm(puppet, 1, {
      skin: SKIN,
      sleeve: SLEEVE,
      sleeveAbove: 18,
    });
    this.mesh = puppet.build('rescue_arm');
    // It moves away from the origin of its mesh
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  reset(): void {
    this.hold = 0;
    this.mesh.visible = false;
  }

  update(rig: CarVisualRig, isHeld: boolean, dt: number): void {
    const rate = isHeld ? GRAB_RATE : LEAVE_RATE;
    this.hold += ((isHeld ? 1 : 0) - this.hold) * (1 - Math.exp(-rate * dt));
    this.mesh.visible = this.hold > 0.02;
    if (!this.mesh.visible) return;

    const { arm, anchor, right } = this;
    if (isHeld) {
      right.crossVectors(rig.forward, rig.up).setY(0).normalize();
      anchor.copy(rig.root.position);
      anchor.y += rig.gripHeight + 1.15;
    }
    const lift = REACH * (1 - this.hold);
    arm.wrist.copy(anchor).addScaledVector(right, 1.35);
    arm.wrist.y += lift;
    arm.shoulder.copy(arm.wrist).addScaledVector(right, 5);
    arm.shoulder.y += 13.5;
    arm.elbowHint.copy(right);

    // Fingers across the toy, the palm down
    this.axisY.copy(right);
    this.axisY.y = 0.28;
    this.axisY.normalize();
    this.axisX.set(0, 1, 0).cross(this.axisY).negate().normalize();
    this.axisZ.crossVectors(this.axisX, this.axisY);
    this.basis.makeBasis(this.axisX, this.axisY, this.axisZ);
    arm.turn.setFromRotationMatrix(this.basis);
    arm.bendFingers(isHeld ? HOLDING_HAND : OPEN_HAND);
    arm.solve();
  }

  dispose(): void {
    disposePuppet(this.mesh);
  }
}
