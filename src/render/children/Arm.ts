import * as THREE from 'three';
import { ball } from '../toys/shapes';
import type { PuppetBuilder } from './PuppetBuilder';

const UPPER_LENGTH = 7.8;
const FOREARM_LENGTH = 7.2;
const PALM_LENGTH = 2.3;
/** A straight arm would leave no way for the elbow to bend. */
const MAX_REACH = (UPPER_LENGTH + FOREARM_LENGTH) * 0.995;

export interface ArmLook {
  skin: THREE.Color;
  sleeve: THREE.Color;
  /** Length of the sleeve above the shoulder, for arms without a body. */
  sleeveAbove?: number;
}

/** How bent the fingers are [rad]. */
export interface Grip {
  knuckles: number;
  fingertips: number;
  thumb: number;
}

export const OPEN_HAND: Grip = { knuckles: 0.25, fingertips: 0.2, thumb: 0.2 };
/** Holds a toy by its sides. */
export const HOLDING_HAND: Grip = {
  knuckles: 1.35,
  fingertips: 0.35,
  thumb: 1.3,
};
/** Pinches a key. */
export const PINCHING_HAND: Grip = {
  knuckles: 0.75,
  fingertips: 0.75,
  thumb: 0.8,
};

/** Tapered limb that hangs from a joint. */
function limb(
  top: number,
  bottom: number,
  length: number,
): THREE.BufferGeometry {
  const segments = top < 0.5 ? 5 : 8;
  return new THREE.CylinderGeometry(
    top,
    bottom,
    length,
    segments,
    1,
    true,
  ).translate(0, -length / 2, 0);
}

/**
 * Arm that finds its own elbow. The hand hangs down with its palm to -Z when it
 * is not turned; everything is in the space of the puppet.
 */
export class Arm {
  /** Target of the wrist and the direction in which the elbow sticks out. */
  readonly wrist = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();
  readonly elbowHint = new THREE.Vector3(0, 0, 1);
  readonly shoulder = new THREE.Vector3();

  private readonly upper: THREE.Bone;
  private readonly forearm: THREE.Bone;
  private readonly hand: THREE.Bone;
  private readonly knuckles: THREE.Bone;
  private readonly fingertips: THREE.Bone;
  private readonly thumb: THREE.Bone;
  private readonly side: number;

  private readonly along = new THREE.Vector3();
  private readonly out = new THREE.Vector3();
  private readonly elbow = new THREE.Vector3();
  private readonly axisX = new THREE.Vector3();
  private readonly axisY = new THREE.Vector3();
  private readonly axisZ = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();

  /** `side` is -1 for the left arm and 1 for the right one. */
  constructor(puppet: PuppetBuilder, side: number, look: ArmLook) {
    const { skin, sleeve, sleeveAbove = 0 } = look;
    this.side = side;

    this.upper = puppet.addBone(null, 0, 0, 0, (batch) => {
      batch.addGeometry(limb(1.35, 1.6, 4.6), sleeve);
      batch.addGeometry(limb(1, 0.95, UPPER_LENGTH), skin);
      if (sleeveAbove > 0) {
        batch.addGeometry(
          limb(2, 1.35, sleeveAbove).translate(0, sleeveAbove, 0),
          sleeve,
        );
      } else {
        batch.addGeometry(ball(1.4, 1.4, 1.4, 8), sleeve);
      }
    });
    this.forearm = puppet.addBone(null, 0, -UPPER_LENGTH, 0, (batch) => {
      batch.addGeometry(ball(1, 1, 1, 7), skin);
      batch.addGeometry(limb(0.98, 0.72, FOREARM_LENGTH), skin);
    });
    const wristY = -UPPER_LENGTH - FOREARM_LENGTH;
    this.hand = puppet.addBone(null, 0, wristY, 0, (batch) => {
      batch.addGeometry(ball(0.76, 0.76, 0.72, 7), skin);
      batch.addGeometry(ball(1.2, 1.4, 0.55, 8).translate(0, -1.3, 0), skin);
    });

    const forFingers = (paint: (x: number, scale: number) => void) => {
      // From the little finger to the one next to the thumb
      [0.8, 0.97, 1.05, 0.95].forEach((scale, i) => {
        paint((i - 1.5) * 0.58 * side, scale);
      });
    };
    const finger = (radius: number, length: number) =>
      new THREE.CapsuleGeometry(radius, length, 1, 5).translate(
        0,
        -length / 2,
        0,
      );
    this.knuckles = puppet.addBone(this.hand, 0, -PALM_LENGTH, 0, (batch) => {
      forFingers((x) => {
        batch.addGeometry(limb(0.33, 0.29, 1.15).translate(x, 0.05, 0), skin);
      });
    });
    this.fingertips = puppet.addBone(this.knuckles, 0, -1.05, 0, (batch) => {
      forFingers((x, scale) => {
        batch.addGeometry(finger(0.29, 0.85 * scale).translate(x, 0, 0), skin);
      });
    });
    this.thumb = puppet.addBone(this.hand, side * 0.95, -0.9, 0, (batch) => {
      batch.addGeometry(finger(0.36, 1.7).rotateZ(side * 0.55), skin);
    });
  }

  bendFingers({ knuckles, fingertips, thumb }: Grip): void {
    this.knuckles.rotation.x = knuckles;
    this.fingertips.rotation.x = fingertips;
    this.thumb.rotation.x = thumb;
    this.thumb.rotation.z = -this.side * thumb * 0.25;
  }

  /** Call after moving the shoulder or the wrist. */
  solve(): void {
    const { shoulder, wrist, along, out, elbow } = this;
    along.subVectors(wrist, shoulder);
    const distance = Math.min(MAX_REACH, Math.max(0.1, along.length()));
    along.normalize();
    out
      .copy(this.elbowHint)
      .addScaledVector(along, -this.elbowHint.dot(along))
      .normalize();

    const near =
      (UPPER_LENGTH ** 2 - FOREARM_LENGTH ** 2 + distance ** 2) /
      (2 * distance);
    const bend = Math.sqrt(Math.max(0, UPPER_LENGTH ** 2 - near ** 2));
    elbow
      .copy(shoulder)
      .addScaledVector(along, near)
      .addScaledVector(out, bend);

    this.upper.position.copy(shoulder);
    this.point(this.upper, shoulder, elbow);
    this.forearm.position.copy(elbow);
    // An arm that is too short leaves the hand where it is supposed to be
    this.point(this.forearm, elbow, wrist);
    this.hand.position.copy(wrist);
    this.hand.quaternion.copy(this.turn);
  }

  /** Turns a bone so that its limb leads from one point to the other. */
  private point(
    bone: THREE.Bone,
    from: THREE.Vector3,
    to: THREE.Vector3,
  ): void {
    this.axisY.subVectors(from, to).normalize();
    this.axisX.crossVectors(this.axisY, this.out).normalize();
    this.axisZ.crossVectors(this.axisX, this.axisY);
    this.basis.makeBasis(this.axisX, this.axisY, this.axisZ);
    bone.quaternion.setFromRotationMatrix(this.basis);
  }
}
