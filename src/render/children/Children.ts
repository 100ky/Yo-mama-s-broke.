import * as THREE from 'three';
import { createPrng } from '../../sim/prng';
import { offsetFromCentre, type Track } from '../../sim/track';
import {
  type CarSnapshot,
  WINDING_TICKS,
  type WorldSnapshot,
} from '../../sim/types';
import type { CarVisualRig } from '../CarVisualRig';
import {
  type Arm,
  type Grip,
  HOLDING_HAND,
  OPEN_HAND,
  PINCHING_HAND,
} from './Arm';
import {
  BOY,
  Child,
  GIRL,
  KNEELING,
  LYING,
  type Posture,
  SITTING,
  STANDING,
} from './Child';
import { RescueArm } from './RescueArm';

/** Place from which a child watches the race every now and then. */
export interface Lookout {
  x: number;
  /** Ground under the child, 0 if missing. */
  y?: number;
  z: number;
  /** Point on the plan that the body faces. */
  faces: readonly [x: number, z: number];
  posture: 'standing' | 'kneeling' | 'sitting' | 'lying';
  /**
   * The child pops up from behind something this high and hides there again.
   * Without it, players must not see this place from both ends of the part below.
   */
  cover?: number;
  hands: 'edge' | 'glass' | 'chin' | 'wave';
  /** Where the hands rest: height above the ground and distance in front [m]. */
  edge?: readonly [height: number, distance: number];
  /** The part of the lap when somebody is there [m from the start line]. */
  from: number;
  to: number;
}

/** Where the camera is and what it looks at. */
export interface View {
  readonly eye: THREE.Vector3;
  readonly target: THREE.Vector3;
}

interface Watcher {
  child: Child;
  arms: readonly [front: Arm, back: Arm];
  /** -1 on the left of the track during the start, 1 on the right. */
  side: number;
  lookout: Lookout | null;
  /** 0 hidden, 1 all the way up. */
  presence: number;
}

const POSTURES: Record<Lookout['posture'], Posture> = {
  standing: STANDING,
  kneeling: KNEELING,
  sitting: SITTING,
  lying: LYING,
};
/** Up on the knees with joy. */
const CHEERING: Posture = { ...KNEELING, hips: 8, lean: 0.1 };
const FLAT_HAND: Grip = { knuckles: 0, fingertips: 0, thumb: 0 };

/** In the menu they kneel next to each other behind the toy on a palm. */
const SHOWING: Posture = { ...KNEELING, hips: 7, lean: 0.3 };
const CURIOUS: Posture = { ...SHOWING, lean: 0.42 };
/** Height of that toy above the road [m]. */
const SHOW_HEIGHT = 17;
/** The palm gets another toy this much lower, out of the picture [m]. */
const SHOW_DROP = 9;
/** Spring that moves the palm up and down. */
const SHOW_STIFFNESS = 150;
const SHOW_DAMPING = 17;
/** The toy looks past the camera and turns to both sides of that [rad]. */
const SHOW_ANGLE = 0.85;
const SHOW_TURN = 0.75;
/** It runs on the spot as if it went this fast [m/s]. */
const SHOW_SPEED = 7;
/** Middle of the palm in front of the wrist, and its skin above it [m]. */
const PALM_REACH = 2.2;
const PALM_THICKNESS = 0.5;

const TURNS = 3;
/** Ticks of one turn of the key, as long as its sound. */
const TURN_TICKS = WINDING_TICKS / TURNS;
/** A wrist can turn this far to either side [rad]. */
const WRIST_TURN = 1.1;
/**
 * What a pinching hand holds, as seen from its wrist: how far it is [m] and at
 * what angle from the straight fingers [rad].
 */
const PINCH_REACH = 3.5;
const PINCH_ANGLE = 0.5;
/** The children kneel this far from the centreline during the start [m]. */
const START_LATERAL = 14.2;
/** They cheer this long after the start [ms]. */
const CHEER_MS = 2600;
/** Moves of the hands from one thing to another [1/s]. */
const HAND_RATE = 14;
const CHEER_RATE = 9;
/** Moves of a child that pops up and hides again [1/s]. */
const SHOW_RATE = 5.5;
const HIDE_RATE = 4;
const SURPRISE_RATE = 10;
/** Chance that somebody comes to a lookout in a lap. */
const LOOKOUT_CHANCE = 0.75;

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const ELBOW_BACK = new THREE.Vector3(0, 0, 1);

const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/**
 * Two children who put the toys on the grid and wind them up. During the race they
 * turn up around the track, and their hands return the toys that fell off.
 */
export class Children {
  readonly root = new THREE.Group();
  private readonly track: Track;
  private readonly rigs: readonly CarVisualRig[];
  private readonly lookouts: readonly Lookout[];
  private readonly playerIndices: readonly number[];
  private readonly watchers: readonly Watcher[];
  private readonly rescueArms: readonly RescueArm[];
  private readonly prng = createPrng(12);
  /** Lookouts that somebody was, or was not, sent to in this lap. */
  private readonly isDecided: boolean[];
  private isAtStart = true;
  private time = 0;

  /** The menu looks from here at the toy on the palm and at the children. */
  readonly portrait: View;
  /** Directions in that picture: to the camera, and to the right. */
  private readonly showFront = new THREE.Vector3();
  private readonly showRight = new THREE.Vector3();
  private readonly showSpot = new THREE.Vector3();
  private shown: CarVisualRig | null = null;
  /** 0 out of the picture, 1 up. */
  private showLift = 0;
  private showLiftSpeed = 0;
  private showTime = 0;

  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  /** World pose of a hand: its wrist, where the fingers and its back point. */
  private readonly wrist = new THREE.Vector3();
  private readonly fingers = new THREE.Vector3();
  private readonly reach = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private readonly axisX = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly unturn = new THREE.Quaternion();
  private readonly gaze = new THREE.Vector3();

  constructor(
    track: Track,
    rigs: readonly CarVisualRig[],
    lookouts: readonly Lookout[],
    playerIndices: number | readonly number[],
  ) {
    this.root.name = 'children_root';
    this.track = track;
    this.rigs = rigs;
    this.lookouts = lookouts;
    this.playerIndices =
      typeof playerIndices === 'number' ? [playerIndices] : playerIndices;
    this.isDecided = lookouts.map(() => false);

    // The nearer hand has the toy in front
    const boy = new Child(BOY);
    const girl = new Child(GIRL);
    this.watchers = [
      {
        child: boy,
        arms: [boy.left, boy.right],
        side: -1,
        lookout: null,
        presence: 1,
      },
      {
        child: girl,
        arms: [girl.right, girl.left],
        side: 1,
        lookout: null,
        presence: 1,
      },
    ];
    this.rescueArms = rigs.map(() => new RescueArm());
    for (const { mesh } of [boy, girl, ...this.rescueArms]) {
      this.root.add(mesh);
    }

    // The sun comes from +X, so this is the side with the light on the faces
    const line = track.samples[0];
    const { showFront, showRight, showSpot } = this;
    showFront.set(line.dirX, 0, line.dirZ);
    if (showFront.x < 0) showFront.negate();
    showRight.crossVectors(WORLD_UP, showFront);
    showSpot.set(line.x, line.y + SHOW_HEIGHT, line.z);
    this.portrait = {
      eye: showSpot.clone().addScaledVector(showFront, 7),
      target: showSpot.clone(),
    };
    this.portrait.eye.y += 2.2;
    this.portrait.target.y += 1.6;
    this.reset();
  }

  /** The toy on the palm, null unless the menu is open. */
  get shownToy(): THREE.Group | null {
    return this.shown?.root ?? null;
  }

  /** Back to the grid before a new race. */
  reset(): void {
    this.shown = null;
    this.isAtStart = true;
    this.isDecided.fill(false);
    const line = this.track.samples[0];
    this.watchers.forEach((watcher, i) => {
      const { child, side } = watcher;
      const { x, y, z } = offsetFromCentre(line, side * START_LATERAL);
      // In the middle between the two toys on this side of the grid
      const behind = 10.6 + i * 2.6;
      child.mesh.position.set(
        x - line.dirX * behind,
        y,
        z - line.dirZ * behind,
      );
      child.mesh.rotation.y = Math.atan2(-line.dirZ * side, line.dirX * side);
      child.mesh.visible = true;
      child.mesh.castShadow = true;
      child.surprise = 0;
      child.setPosture(KNEELING);
      watcher.lookout = null;
      watcher.presence = 1;
    });
    for (const arm of this.rescueArms) {
      arm.reset();
    }
    for (const rig of this.rigs) {
      rig.windUp = 0;
    }
  }

  /** Call when the toys are already where they should be drawn. */
  update(snapshot: WorldSnapshot, dt: number): void {
    const { race, cars } = snapshot;
    this.time += dt;
    if (race.countdownTicks > 0 || race.timeMs < CHEER_MS) {
      for (const watcher of this.watchers) {
        this.playStart(watcher, snapshot, dt);
      }
    } else {
      if (this.isAtStart) this.leaveStart();
      this.watchRace(snapshot, dt);
    }
    for (let i = 0; i < this.rescueArms.length; i += 1) {
      const isRescue = cars[i].isHeld && race.countdownTicks === 0;
      this.rescueArms[i].update(this.rigs[i], isRescue, dt);
    }
  }

  // --- The menu --------------------------------------------------------------

  /** The girl holds the picked player's toy on her palm and both look at it. */
  present(
    car: CarSnapshot,
    dt: number,
    shownIndex = this.playerIndices[0],
  ): void {
    this.time += dt;
    const [boy, girl] = this.watchers;
    const rig = this.rigs[shownIndex];
    if (!this.shown) {
      this.gather(boy.child, -17, 5.5, CURIOUS, -0.35);
      this.gather(girl.child, -15, -4.5, SHOWING, 0);
      this.takeToy(rig);
      this.showLift = 0;
      this.showLiftSpeed = 0;
    }

    // Another toy comes after the old one has left the picture
    const goal = this.shown === rig ? 1 : 0;
    this.showLiftSpeed +=
      ((goal - this.showLift) * SHOW_STIFFNESS -
        this.showLiftSpeed * SHOW_DAMPING) *
      dt;
    this.showLift += this.showLiftSpeed * dt;
    if (goal === 0 && this.showLift < 0.05) this.takeToy(rig);

    const { wrist, fingers, back, showFront, showRight, showSpot } = this;
    const { left: arm } = girl.child;
    const breath = Math.sin(this.time * 1.9) * 0.1;
    this.showTime += dt;
    wrist.copy(showSpot);
    wrist.y -= SHOW_DROP * (1 - this.showLift) - breath;
    this.shown?.show(
      wrist,
      Math.atan2(-showFront.x, -showFront.z) +
        SHOW_ANGLE -
        SHOW_TURN * Math.sin(this.showTime * 0.7),
      this.showTime * SHOW_SPEED,
      car,
      dt,
    );

    fingers.copy(showFront).addScaledVector(showRight, 0.25).normalize();
    wrist.addScaledVector(fingers, -PALM_REACH).y -= PALM_THICKNESS;
    back.copy(WORLD_UP).negate();
    arm.elbowHint.set(-0.6, -1, 0.3);
    arm.bendFingers(FLAT_HAND);
    this.placeHand(girl.child, arm, 1);
    arm.solve();

    for (const { child } of this.watchers) {
      child.joy = 0.8;
      child.surprise *= Math.exp(-SURPRISE_RATE * 0.4 * dt);
      this.watchToy(child, shownIndex, dt);
    }
  }

  /** Children take their places in the picture. */
  private gather(
    child: Child,
    ahead: number,
    right: number,
    posture: Posture,
    turn: number,
  ): void {
    const { showFront, showRight, gaze } = this;
    child.mesh.position
      .copy(this.showSpot)
      .addScaledVector(showFront, ahead)
      .addScaledVector(showRight, right).y -= SHOW_HEIGHT;
    gaze.copy(showFront).addScaledVector(showRight, turn);
    child.mesh.rotation.y = Math.atan2(-gaze.x, -gaze.z);
    child.setPosture(posture);
    for (const arm of [child.left, child.right]) {
      const side = arm === child.left ? -1 : 1;
      arm.wrist.copy(arm.shoulder);
      arm.wrist.x += side * 2;
      arm.wrist.y -= 13;
      arm.turn.identity();
      arm.elbowHint.copy(ELBOW_BACK);
      arm.bendFingers(OPEN_HAND);
      arm.solve();
    }
  }

  private takeToy(rig: CarVisualRig): void {
    this.shown = rig;
    this.showTime = 0;
    for (const { child } of this.watchers) {
      child.surprise = 1;
    }
  }

  // --- The start -------------------------------------------------------------

  private playStart(
    { child, arms, side }: Watcher,
    { race, cars }: WorldSnapshot,
    dt: number,
  ): void {
    const isRacing = race.countdownTicks === 0;
    for (let row = 0; row < arms.length; row += 1) {
      // The grid alternates between the left and the right side
      const slot = row * 2 + (side < 0 ? 0 : 1);
      if (slot >= this.rigs.length) continue;
      const rig = this.rigs[slot];
      arms[row].elbowHint.copy(ELBOW_BACK);
      if (isRacing) {
        this.cheer(child, arms[row], dt);
      } else if (cars[slot].isHeld) {
        this.holdToy(child, arms[row], rig, side);
      } else {
        this.windUp(child, arms[row], rig, side, race.countdownTicks, dt);
      }
      arms[row].solve();
    }
    child.setPosture(isRacing ? CHEERING : KNEELING);
    child.joy = isRacing ? 1 : 0.45;
    this.watchToy(
      child,
      isRacing ? this.playerIndices[0] : side < 0 ? 0 : 1,
      dt,
    );
  }

  /** The palm is on the roof, the fingers reach over the far side. */
  private holdToy(
    child: Child,
    arm: Arm,
    rig: CarVisualRig,
    side: number,
  ): void {
    this.readFrame(rig);
    this.wrist
      .copy(rig.root.position)
      .addScaledVector(this.up, rig.gripHeight + 0.6)
      .addScaledVector(this.right, side * 1.35);
    this.fingers
      .copy(this.right)
      .multiplyScalar(-side)
      .addScaledVector(this.up, -0.12);
    this.back.copy(this.up);
    this.placeHand(child, arm, 1);
    arm.bendFingers(HOLDING_HAND);
  }

  /** One turn of the wrist (key), flick (switch), or gentle tap (steam). */
  private windUp(
    child: Child,
    arm: Arm,
    rig: CarVisualRig,
    side: number,
    countdownTicks: number,
    dt: number,
  ): void {
    const turn = TURNS - Math.ceil(countdownTicks / TURN_TICKS);
    const played = 1 - ((countdownTicks - 1) % TURN_TICKS) / TURN_TICKS;
    const turning =
      turn < 0 ? 0 : THREE.MathUtils.smoothstep(played, 0.05, 0.5);
    const returning =
      turn < 0 ? 0 : THREE.MathUtils.smoothstep(played, 0.58, 0.95);

    this.readFrame(rig);
    const { reach, back } = this;
    reach
      .copy(this.forward)
      .multiplyScalar(0.55)
      .addScaledVector(this.up, -0.62)
      .addScaledVector(this.right, -side * 0.6)
      .normalize();

    if (rig.starterKind === 'switch') {
      rig.windUp = turn >= 2 ? 1 : 0;
      const tapLift = turn >= 2 ? 0.35 : Math.sin(played * Math.PI) * 0.25;
      rig.starter
        .getWorldPosition(this.wrist)
        .addScaledVector(this.forward, -0.5)
        .addScaledVector(this.up, tapLift)
        .addScaledVector(reach, -PINCH_REACH * 0.95);
      back.copy(this.up).projectOnPlane(reach).normalize();
      this.fingers
        .copy(reach)
        .multiplyScalar(Math.cos(PINCH_ANGLE))
        .addScaledVector(back, Math.sin(PINCH_ANGLE));
      this.placeHand(child, arm, approach(HAND_RATE, dt));
      arm.bendFingers(turn >= 2 ? PINCHING_HAND : OPEN_HAND);
      return;
    }

    if (rig.starterKind === 'steam') {
      rig.windUp = Math.max(0, turn + turning);
      const pat = Math.sin(played * Math.PI) * 0.45;
      rig.starter
        .getWorldPosition(this.wrist)
        .addScaledVector(this.up, 2.2 + pat)
        .addScaledVector(this.right, side * 0.8);
      this.fingers
        .copy(this.up)
        .multiplyScalar(-0.7)
        .addScaledVector(this.right, -side * 0.5);
      back.copy(this.up);
      this.placeHand(child, arm, approach(HAND_RATE, dt));
      arm.bendFingers(OPEN_HAND);
      return;
    }

    rig.windUp = 2 * WRIST_TURN * (Math.max(0, turn) + turning);
    // From behind, above and the side, so that players see their toy
    rig.starter
      .getWorldPosition(this.wrist)
      .addScaledVector(this.forward, -0.45)
      .addScaledVector(reach, -PINCH_REACH);
    // The hand turns around the line from the wrist to what the fingers pinch
    back
      .copy(this.up)
      .projectOnPlane(reach)
      .normalize()
      .applyAxisAngle(
        this.forward,
        -WRIST_TURN * (2 * (turning - returning) - 1),
      )
      .projectOnPlane(reach)
      .normalize();
    this.fingers
      .copy(reach)
      .multiplyScalar(Math.cos(PINCH_ANGLE))
      .addScaledVector(back, Math.sin(PINCH_ANGLE));
    this.placeHand(child, arm, approach(HAND_RATE, dt));
    const isLoose = returning > 0 && returning < 1;
    arm.bendFingers(isLoose ? OPEN_HAND : PINCHING_HAND);
  }

  private cheer(child: Child, arm: Arm, dt: number): void {
    this.raiseHand(child, arm);
    this.placeHand(child, arm, approach(CHEER_RATE, dt));
  }

  // --- The race --------------------------------------------------------------

  private leaveStart(): void {
    this.isAtStart = false;
    for (const watcher of this.watchers) {
      watcher.presence = 0;
      watcher.child.mesh.visible = false;
      // Hands on the toys need a shadow, heads far from the road do not
      watcher.child.mesh.castShadow = false;
    }
  }

  private watchRace({ cars }: WorldSnapshot, dt: number): void {
    const { length } = this.track;
    for (let i = 0; i < this.lookouts.length; i += 1) {
      const lookout = this.lookouts[i];
      const isAnyOpen = this.playerIndices.some((index) => {
        const { progress } = cars[index];
        return this.isOpen(lookout, ((progress % length) + length) % length);
      });
      if (!isAnyOpen) {
        this.isDecided[i] = false;
      } else if (!this.isDecided[i]) {
        this.isDecided[i] = true;
        if (this.prng.next() < LOOKOUT_CHANCE) this.sendTo(lookout);
      }
    }

    const focusIndex = this.playerIndices[0];
    const focusCar = cars[focusIndex];
    const isFlying = !focusCar.isGrounded || focusCar.isHeld;
    for (const watcher of this.watchers) {
      const { lookout, child, arms } = watcher;
      if (!lookout) continue;
      const watcherIndex =
        this.playerIndices.find((index) => {
          const { progress } = cars[index];
          return this.isOpen(lookout, ((progress % length) + length) % length);
        }) ?? focusIndex;
      const isOpen = this.playerIndices.some((index) => {
        const { progress } = cars[index];
        return this.isOpen(lookout, ((progress % length) + length) % length);
      });
      const { y = 0, cover = 0 } = lookout;
      watcher.presence +=
        ((isOpen ? 1 : 0) - watcher.presence) *
        approach(isOpen ? SHOW_RATE : HIDE_RATE, dt);
      if (!isOpen && (cover === 0 || watcher.presence < 0.02)) {
        watcher.lookout = null;
        child.mesh.visible = false;
        continue;
      }
      child.mesh.position.y = y - cover * (1 - watcher.presence);
      child.joy = 0.8;
      child.surprise +=
        ((isFlying ? 1 : 0) - child.surprise) * approach(SURPRISE_RATE, dt);
      for (const arm of arms) {
        this.rest(child, arm, lookout);
        this.placeHand(child, arm, 1);
        arm.solve();
      }
      this.watchToy(child, watcherIndex, dt);
    }
  }

  private isOpen({ from, to }: Lookout, distance: number): boolean {
    return from < to
      ? distance >= from && distance < to
      : distance >= from || distance < to;
  }

  /** Whoever is free goes to the lookout. */
  private sendTo(lookout: Lookout): void {
    const first = this.prng.next() < 0.5 ? 0 : 1;
    let watcher = this.watchers[first];
    if (watcher.lookout) watcher = this.watchers[1 - first];
    if (watcher.lookout) return;

    const { x, y = 0, z, faces, cover = 0 } = lookout;
    const { child } = watcher;
    watcher.lookout = lookout;
    watcher.presence = cover > 0 ? 0 : 1;
    child.mesh.position.set(x, y - cover, z);
    child.mesh.rotation.y = Math.atan2(x - faces[0], z - faces[1]);
    child.mesh.visible = true;
    child.setPosture(POSTURES[lookout.posture]);
  }

  /** Where the hands are while the child only watches. */
  private rest(child: Child, arm: Arm, { hands, edge }: Lookout): void {
    if (hands === 'wave') {
      this.raiseHand(child, arm);
      return;
    }
    const { wrist, fingers, back } = this;
    const side = arm === child.left ? -1 : 1;
    const { quaternion } = child.mesh;
    if (hands === 'chin') {
      // The elbows are on the floor
      arm.elbowHint.set(side * 0.6, -1, -0.2);
      wrist.copy(arm.shoulder);
      wrist.set(side * 2.6, wrist.y + 1.4, wrist.z - 5.2);
      fingers.set(side * 0.35, 1, 0.3).applyQuaternion(quaternion);
      back.set(side * 0.4, -0.2, -1).applyQuaternion(quaternion);
      arm.bendFingers(OPEN_HAND);
    } else {
      const [height, distance] = edge ?? [10, 6];
      arm.elbowHint.set(side * 0.7, -0.6, 0.5);
      if (hands === 'edge') {
        wrist.set(side * 5, height + 0.7, 0.6 - distance);
        fingers.set(-side * 0.25, -0.12, -1).applyQuaternion(quaternion);
        back.copy(WORLD_UP);
        arm.bendFingers(OPEN_HAND);
      } else {
        wrist.set(side * 6.2, height, 0.75 - distance);
        fingers.set(side * 0.3, 1, 0).applyQuaternion(quaternion);
        back.set(0, 0, 1).applyQuaternion(quaternion);
        arm.bendFingers(FLAT_HAND);
      }
    }
    child.mesh.localToWorld(wrist);
  }

  // --- Hands -----------------------------------------------------------------

  private raiseHand(child: Child, arm: Arm): void {
    const side = arm === child.left ? -1 : 1;
    arm.elbowHint.copy(ELBOW_BACK);
    const wave = Math.sin(this.time * 17 + side);
    const { quaternion } = child.mesh;
    this.wrist.copy(arm.shoulder);
    this.wrist.x += side * (3 + wave * 0.5);
    this.wrist.y += 9 + wave * 1.3;
    this.wrist.z -= 2;
    child.mesh.localToWorld(this.wrist);
    this.fingers.set(side * 0.25, 1, 0).applyQuaternion(quaternion);
    this.back.set(0, 0, 1).applyQuaternion(quaternion);
    arm.bendFingers(OPEN_HAND);
  }

  private readFrame({ forward, up }: CarVisualRig): void {
    this.forward.copy(forward);
    this.up.copy(up);
    this.right.crossVectors(forward, up);
  }

  /** Moves the hand by `part` of its way to the pose in wrist, fingers and back. */
  private placeHand({ mesh }: Child, arm: Arm, part: number): void {
    this.fingers.normalize().negate();
    this.axisX.crossVectors(this.fingers, this.back).normalize();
    this.back.crossVectors(this.axisX, this.fingers);
    this.basis.makeBasis(this.axisX, this.fingers, this.back);
    this.turn
      .setFromRotationMatrix(this.basis)
      .premultiply(this.unturn.copy(mesh.quaternion).invert());
    mesh.updateMatrixWorld();
    arm.wrist.lerp(mesh.worldToLocal(this.wrist), part);
    arm.turn.slerp(this.turn, part);
  }

  private watchToy(child: Child, index: number, dt: number): void {
    this.gaze.copy(this.rigs[index].root.position).y += 0.8;
    child.watch(this.gaze, dt);
  }

  dispose(): void {
    for (const { child } of this.watchers) {
      child.dispose();
    }
    for (const arm of this.rescueArms) {
      arm.dispose();
    }
  }
}
