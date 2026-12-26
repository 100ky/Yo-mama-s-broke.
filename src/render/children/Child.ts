import * as THREE from 'three';
import type { SceneryBatch } from '../SceneryBatch';
import { ball } from '../toys/shapes';
import { Arm } from './Arm';
import { disposePuppet, PuppetBuilder } from './PuppetBuilder';

export interface ChildLook {
  skin: number;
  hair: number;
  eyes: number;
  /** Stripes of the T-shirt from the hem up. */
  shirt: readonly number[];
  bottoms: number;
  hairstyle: 'mop' | 'pigtails';
  hasFreckles: boolean;
}

/** Ginger boy in a striped T-shirt. */
export const BOY: ChildLook = {
  skin: 0xf0b48c,
  hair: 0xa8501f,
  eyes: 0x3f7a4c,
  shirt: [0xc4562a, 0xeadbb4, 0xc4562a, 0xeadbb4, 0xc4562a],
  bottoms: 0x3a5a7a,
  hairstyle: 'mop',
  hasFreckles: true,
};

/** Dark-haired girl with two pigtails. */
export const GIRL: ChildLook = {
  skin: 0xdb9e72,
  hair: 0x3a2419,
  eyes: 0x5a3a20,
  shirt: [0xd9a032, 0xd9a032, 0xd9a032, 0xd9a032, 0xeadbb4],
  bottoms: 0x7d3345,
  hairstyle: 'pigtails',
  hasFreckles: false,
};

const color = (hex: number) => new THREE.Color(hex);
const WHITE = color(0xfaf6ec);
const BLACK = color(0x1d1817);
const LIPS = color(0x8c2f2c);
const TONGUE = color(0xe07a78);
const RIBBON = color(0xc4362a);
const SHOE = color(0x5a3626);
const SOCK = color(0xe9e2cf);

const TORSO_LENGTH = 11.5;
const SHOULDER_X = 4.3;
const SHOULDER_Y = 10.4;
const HEAD_Y = 4.7;
const EYE_X = 1.62;
const EYE_Y = 0.35;
const EYE_Z = -3.35;
const EYE_RADIUS = 1.12;
const BROWS_Y = HEAD_Y + 1.8;
const THIGH = 7.6;
const SHIN = 7.9;

/** Eyes cannot turn any further, then the whole head has to [rad]. */
const MAX_EYE_TURN = 0.45;
const MAX_HEAD_TURN = 1.35;
const MAX_HEAD_PITCH = 1;
/** Eyes do the rest of looking up and down. */
const HEAD_PITCH_PART = 0.65;
const LID_OPEN = 0.95;
const LID_CLOSED = -1;

/** How the child sits, stands or lies, before it moves its head and hands. */
export interface Posture {
  /** Height of the hips above the ground. */
  hips: number;
  /** How far the back leans forwards [rad]. */
  lean: number;
  /** Angles of the thighs and of the knees [rad]; both 0 for standing. */
  thighs: number;
  knees: number;
}

export const STANDING: Posture = {
  hips: THIGH + SHIN,
  lean: 0.12,
  thighs: 0,
  knees: 0,
};
/** On the heels, bent over something on the floor. */
export const KNEELING: Posture = {
  hips: 6.4,
  lean: 0.5,
  thighs: 0.75,
  knees: -2.2,
};
/** On the floor with the knees apart. */
export const SITTING: Posture = {
  hips: 3.3,
  lean: 0.3,
  thighs: 1.35,
  knees: -2.5,
};
/** On the belly. */
export const LYING: Posture = {
  hips: 2.6,
  lean: 1.22,
  thighs: -1.5,
  knees: -0.9,
};

function paintHead(batch: SceneryBatch, look: ChildLook): void {
  const skin = color(look.skin);
  const hair = color(look.hair);
  const blush = skin.clone().lerp(color(0xe2604e), 0.32);
  const add = (part: THREE.BufferGeometry, paint: THREE.Color) =>
    batch.addGeometry(part.translate(0, HEAD_Y, 0), paint);

  add(limbBetween(1.5, 1.7, 2.4).translate(0, -3.2, 0.4), skin);
  add(ball(4.25, 4.45, 4.2, 16), skin);
  add(ball(3.4, 2.2, 3, 9).translate(0, -2, -0.9), skin);
  add(ball(0.62, 0.52, 0.6, 8).translate(0, -0.75, -4.3), blush);
  for (const side of [-1, 1]) {
    add(ball(1.45, 1.15, 1, 8).translate(side * 2.15, -1.5, -2.95), blush);
    add(ball(0.55, 1.05, 0.85, 7).translate(side * 4.2, -0.2, 0.2), skin);
    if (look.hasFreckles) {
      for (const [x, y, z] of [
        [1.6, -0.95, -3.86],
        [2.1, -1.3, -3.9],
        [2.6, -0.95, -3.55],
        [2.75, -1.6, -3.65],
      ]) {
        add(new THREE.OctahedronGeometry(0.14).translate(side * x, y, z), hair);
      }
    }
  }

  if (look.hairstyle === 'mop') {
    add(
      new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, 1.75)
        .scale(4.65, 4.75, 4.6)
        .rotateX(0.62)
        .translate(0, 0.35, 0.25),
      hair,
    );
    // Tufts that stick out in all directions
    for (const [x, y, z, tilt, size] of [
      [-2.9, 3, -3, 0.5, 1],
      [-1.5, 3.55, -3.45, 0.2, 1.1],
      [0.1, 3.7, -3.6, -0.1, 1.15],
      [1.6, 3.5, -3.4, -0.35, 1.05],
      [3, 2.9, -2.85, -0.55, 0.95],
      [0.6, 5.1, 0.2, 2.8, 0.9],
      [-0.7, 5, 0.6, -2.7, 0.8],
    ]) {
      add(
        ball(0.95, 1.35, 0.7, 6)
          .scale(size, size, size)
          .rotateZ(tilt)
          .translate(x, y, z),
        hair,
      );
    }
  } else {
    add(
      new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, 1.62)
        .scale(4.6, 4.7, 4.55)
        .rotateX(0.6)
        .translate(0, 0.3, 0.25),
      hair,
    );
    // Fringe
    for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) {
      add(
        ball(0.95, 1.05, 0.5, 6).translate(
          x,
          3.45 - Math.abs(x) * 0.16,
          -3.35 + Math.abs(x) * 0.33,
        ),
        hair,
      );
    }
    for (const side of [-1, 1]) {
      const addToTail = (part: THREE.BufferGeometry, paint: THREE.Color) =>
        add(part.rotateZ(side * 0.35).translate(side * 4.5, 1.1, 1), paint);
      addToTail(ball(0.75, 0.75, 0.75, 6), RIBBON);
      addToTail(ball(1.35, 2, 1.35, 8).translate(side * 0.2, -2, 0), hair);
      addToTail(ball(0.9, 1.5, 0.9, 7).translate(side * 0.2, -4, 0), hair);
      for (const lift of [-0.6, 0.6]) {
        addToTail(
          ball(0.9, 0.5, 0.35, 6)
            .rotateZ(lift)
            .translate(side * 0.7, lift * 1.1, -0.3),
          RIBBON,
        );
      }
    }
  }
}

/** Round piece of the eyeball that looks to -Z; `size` is half its angle. */
function eyeCap(radius: number, size: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(
    radius,
    12,
    size > 1 ? 4 : 1,
    0,
    Math.PI * 2,
    0,
    size,
  ).rotateX(-Math.PI / 2);
}

function limbBetween(
  top: number,
  bottom: number,
  length: number,
): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(top, bottom, length, 8, 1, true);
}

/** Child that plays with the toys. It is a giant next to them and faces -Z. */
export class Child {
  readonly mesh: THREE.SkinnedMesh;
  readonly left: Arm;
  readonly right: Arm;
  /** 0 a calm smile, 1 laughing out loud. */
  joy = 0.6;
  /** 0 to 1, eyebrows up and the mouth round. */
  surprise = 0;

  private readonly torso: THREE.Bone;
  private readonly head: THREE.Bone;
  private readonly eyes: readonly THREE.Bone[];
  private readonly lids: readonly THREE.Bone[];
  private readonly brows: THREE.Bone;
  private readonly mouth: THREE.Bone;
  private readonly thighs: readonly THREE.Bone[];
  private readonly shins: readonly THREE.Bone[];
  private readonly toTarget = new THREE.Vector3();
  private readonly headTurn = new THREE.Euler(0, 0, 0, 'YXZ');
  private yaw = 0;
  private pitch = 0;
  private blinkIn = 2;
  private time: number;

  constructor(look: ChildLook) {
    const puppet = new PuppetBuilder();
    const skin = color(look.skin);
    const hair = color(look.hair);
    const bottoms = color(look.bottoms);
    const shirt = look.shirt.map(color);
    this.time = look.hair % 10;

    this.torso = puppet.addBone(null, 0, 0, 0, (batch) => {
      const band = TORSO_LENGTH / shirt.length;
      // The hem hangs over the shorts all the way around
      const radiusAt = (y: number) => 4.1 - 0.35 * Math.sin((y / 11.5) * 1.9);
      shirt.forEach((paint, i) => {
        batch.addGeometry(
          new THREE.CylinderGeometry(
            radiusAt((i + 1) * band),
            radiusAt(i * band),
            band,
            12,
            1,
            true,
          )
            .scale(1.12, 1, 0.9)
            .translate(0, (i + 0.5) * band - 0.6, 0),
          paint,
        );
      });
      const top = shirt[shirt.length - 1];
      batch.addGeometry(
        ball(4.5, 1.6, 3.4, 10).translate(0, TORSO_LENGTH - 0.8, 0),
        top,
      );
      batch.addGeometry(ball(4.3, 3, 3.45, 9).translate(0, -0.8, 0), bottoms);
    });

    this.head = puppet.addBone(null, 0, TORSO_LENGTH, 0, (batch) => {
      paintHead(batch, look);
    });
    const eyes: THREE.Bone[] = [];
    const lids: THREE.Bone[] = [];
    for (const side of [-1, 1]) {
      const at = [side * EYE_X, HEAD_Y + EYE_Y, EYE_Z] as const;
      eyes.push(
        puppet.addBone(this.head, ...at, (batch) => {
          const add = (radius: number, size: number, paint: THREE.Color) =>
            batch.addGeometry(eyeCap(radius, size), paint);
          add(EYE_RADIUS, Math.PI / 2, WHITE);
          add(EYE_RADIUS + 0.03, 0.62, color(look.eyes));
          add(EYE_RADIUS + 0.06, 0.36, BLACK);
          batch.addGeometry(
            eyeCap(EYE_RADIUS + 0.09, 0.15)
              .rotateY(-0.2)
              .rotateX(0.22),
            WHITE,
          );
        }),
      );
      lids.push(
        puppet.addBone(this.head, ...at, (batch) => {
          // Even the middle of each flat face has to stay above the pupil
          batch.addGeometry(
            new THREE.SphereGeometry(
              EYE_RADIUS * 1.18,
              10,
              3,
              0,
              Math.PI * 2,
              0,
              Math.PI / 2,
            ),
            skin,
          );
        }),
      );
    }
    this.eyes = eyes;
    this.lids = lids;

    this.brows = puppet.addBone(this.head, 0, BROWS_Y, -3.9, (batch) => {
      for (const side of [-1, 1]) {
        batch.addGeometry(
          new THREE.CapsuleGeometry(0.24, 1.25, 2, 6)
            .rotateZ(Math.PI / 2 - side * 0.16)
            .rotateY(-side * 0.35)
            .translate(side * 1.75, 0, 0.12),
          hair,
        );
      }
    });

    this.mouth = puppet.addBone(this.head, 0, HEAD_Y - 1.95, -3.72, (batch) => {
      const lower = (radius: number, height: number, depth: number) =>
        new THREE.SphereGeometry(
          1,
          14,
          3,
          0,
          Math.PI * 2,
          Math.PI / 2,
          Math.PI / 2,
        ).scale(radius, height, depth);
      batch.addGeometry(lower(1.6, 1.5, 0.45), LIPS);
      batch.addGeometry(lower(1.4, 0.45, 0.52), WHITE);
      batch.addGeometry(
        ball(0.8, 0.5, 0.4, 7).translate(0, -0.95, -0.08),
        TONGUE,
      );
      // Lid over the open half
      batch.addGeometry(
        new THREE.CircleGeometry(1.6, 12)
          .rotateX(-Math.PI / 2)
          .scale(1, 1, 0.45 / 1.6),
        LIPS,
      );
    });
    // Along the face, which goes back to the chin
    this.mouth.rotation.x = 0.3;

    const thighs: THREE.Bone[] = [];
    const shins: THREE.Bone[] = [];
    for (const side of [-1, 1]) {
      const thigh = puppet.addBone(null, side * 2, 0, 0, (batch) => {
        batch.addGeometry(
          limbBetween(2.1, 1.9, 5).translate(0, -2.5, 0),
          bottoms,
        );
        batch.addGeometry(
          limbBetween(1.6, 1.3, THIGH).translate(0, -THIGH / 2, 0),
          skin,
        );
      });
      thighs.push(thigh);
      shins.push(
        puppet.addBone(thigh, 0, -THIGH, 0, (batch) => {
          batch.addGeometry(ball(1.35, 1.35, 1.35, 7), skin);
          batch.addGeometry(
            limbBetween(1.3, 0.95, SHIN - 1).translate(0, -SHIN / 2, 0),
            skin,
          );
          batch.addGeometry(
            limbBetween(1.12, 1.05, 2.4).translate(0, 2 - SHIN, 0),
            SOCK,
          );
          batch.addGeometry(
            ball(1.25, 0.9, 2.3, 7).translate(0, 0.8 - SHIN, -0.9),
            SHOE,
          );
        }),
      );
    }
    this.thighs = thighs;
    this.shins = shins;

    const armLook = { skin, sleeve: shirt[shirt.length - 2] };
    this.left = new Arm(puppet, -1, armLook);
    this.right = new Arm(puppet, 1, armLook);
    this.mesh = puppet.build('child');
    this.setPosture(STANDING);
  }

  setPosture({ hips, lean, thighs, knees }: Posture): void {
    this.torso.position.set(0, hips, 0);
    this.torso.rotation.x = -lean;
    this.torso.updateMatrix();
    this.head.position.set(0, TORSO_LENGTH, 0).applyMatrix4(this.torso.matrix);
    for (const arm of [this.left, this.right]) {
      arm.shoulder
        .set(arm === this.left ? -SHOULDER_X : SHOULDER_X, SHOULDER_Y, 0)
        .applyMatrix4(this.torso.matrix);
    }
    this.thighs.forEach((thigh, i) => {
      thigh.position.set(i === 0 ? -2 : 2, hips, 0);
      thigh.rotation.x = thighs;
      this.shins[i].rotation.x = knees;
    });
  }

  /** Follows the target with the eyes at once and with the head a bit later. */
  watch(target: THREE.Vector3, dt: number): void {
    this.time += dt;
    const { toTarget } = this;
    this.mesh.worldToLocal(toTarget.copy(target)).sub(this.head.position);
    toTarget.y -= HEAD_Y;
    const yaw = Math.atan2(-toTarget.x, -toTarget.z);
    const pitch = Math.atan2(toTarget.y, Math.hypot(toTarget.x, toTarget.z));

    const clamp = THREE.MathUtils.clamp;
    const part = 1 - Math.exp(-7 * dt);
    this.yaw += (clamp(yaw, -MAX_HEAD_TURN, MAX_HEAD_TURN) - this.yaw) * part;
    this.pitch +=
      (clamp(pitch, -MAX_HEAD_PITCH, MAX_HEAD_PITCH) - this.pitch) * part;
    this.headTurn.set(
      this.pitch * HEAD_PITCH_PART,
      this.yaw,
      Math.sin(this.time * 1.7) * 0.06,
    );
    this.head.quaternion.setFromEuler(this.headTurn);

    const eyeYaw = clamp(yaw - this.yaw, -MAX_EYE_TURN, MAX_EYE_TURN);
    const eyePitch = clamp(
      pitch - this.pitch * HEAD_PITCH_PART,
      -MAX_EYE_TURN,
      MAX_EYE_TURN,
    );
    for (const eye of this.eyes) {
      eye.rotation.set(eyePitch, eyeYaw, 0, 'YXZ');
    }
    this.animateFace(eyePitch, dt);
  }

  private animateFace(eyePitch: number, dt: number): void {
    this.blinkIn -= dt;
    if (this.blinkIn < -0.14) {
      this.blinkIn = 1.6 + 2.2 * Math.abs(Math.sin(this.time * 7.3));
    }
    const isBlinking = this.blinkIn < 0;
    const lid = isBlinking ? LID_CLOSED : LID_OPEN + eyePitch * 0.5;
    for (const bone of this.lids) {
      bone.rotation.x += (lid - bone.rotation.x) * (1 - Math.exp(-45 * dt));
    }

    const { surprise } = this;
    const giggle = 1 + 0.12 * Math.sin(this.time * 19) * this.joy;
    this.brows.position.y = BROWS_Y + surprise * 0.8 + this.joy * 0.15;
    this.mouth.scale.set(
      1 - surprise * 0.42,
      (0.28 + 0.72 * this.joy) * giggle * (1 - surprise) + surprise * 1.25,
      1,
    );
  }

  dispose(): void {
    disposePuppet(this.mesh);
  }
}
