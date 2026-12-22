import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarSnapshot } from '../../sim/types';
import { CarVisualRig } from '../CarVisualRig';
import { createTinCarTexture } from '../textures';
import { addWindUpKey, ball, crossBar, longBar } from './shapes';

const WHITE = new THREE.Color(0xffffff);
const CREAM = new THREE.Color(0xeadbb4);
const CHROME = new THREE.Color(0xd2cfc4);
const TYRE = new THREE.Color(0x2b2826);
const HEADLAMP = new THREE.Color(0xfff0b8);
const TAIL_LAMP = new THREE.Color(0xd8321f);

const BODY_WIDTH = 1.24;
/** How far the wind-up key turns while the car drives one metre [rad]. */
const KEY_TURN = 0.35;

/** Pressed tin shell: the outline seen from the side, stretched across. */
function createShell(): THREE.BufferGeometry {
  const outline = new THREE.Shape()
    .moveTo(-1.2, 0.26)
    .lineTo(1.16, 0.26)
    .quadraticCurveTo(1.27, 0.3, 1.24, 0.52)
    .quadraticCurveTo(1.2, 0.68, 0.98, 0.72)
    .lineTo(0.4, 0.8)
    .quadraticCurveTo(0.26, 1.12, 0.05, 1.16)
    .quadraticCurveTo(-0.3, 1.22, -0.55, 1.12)
    .quadraticCurveTo(-0.8, 0.98, -0.9, 0.78)
    .quadraticCurveTo(-1.2, 0.74, -1.25, 0.5)
    .quadraticCurveTo(-1.27, 0.3, -1.2, 0.26);
  const bevel = 0.12;
  const shell = new THREE.ExtrudeGeometry(outline, {
    depth: BODY_WIDTH - bevel * 2,
    curveSegments: 5,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  });
  shell.translate(0, 0, bevel - BODY_WIDTH / 2).rotateY(Math.PI / 2);

  // Layout of the sheet is described at createTinCarTexture()
  const sheet = 2.6;
  const position = shell.getAttribute('position');
  const normal = shell.getAttribute('normal');
  const uv = shell.getAttribute('uv');
  for (let i = 0; i < position.count; i += 1) {
    const isSide = Math.abs(normal.getX(i)) > 0.8;
    uv.setXY(
      i,
      0.5 - position.getZ(i) / sheet,
      isSide
        ? 1 - (1.215 - position.getY(i)) / sheet
        : 1 - (0.975 + 0.65 + position.getX(i)) / sheet,
    );
  }
  return toCreasedNormals(shell, 0.9);
}

/** Tin wind-up car from an old toy box. */
export class TinCarRig extends CarVisualRig {
  private readonly key: THREE.Mesh;
  private readonly frontLeftWheel: THREE.Mesh;
  private readonly frontRightWheel: THREE.Mesh;

  constructor(paintColor = 0xb23a2e) {
    const paint = new THREE.Color(paintColor);
    super(
      new THREE.MeshStandardMaterial({
        map: createTinCarTexture(paint),
        vertexColors: true,
        roughness: 0.35,
        metalness: 0.1,
      }),
    );

    const body = this.buildGeometry((batch) => {
      batch.addGeometry(createShell(), WHITE, true);
      for (const side of [-1, 1]) {
        for (const z of [-0.82, 0.82]) {
          batch.addGeometry(
            new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2)
              .scale(0.25, 0.38, 0.47)
              .translate(side * 0.67, 0.33, z),
            paint,
          );
        }
        batch.addBox(
          side < 0 ? [-0.86, -0.6] : [0.6, 0.86],
          [0.25, 0.32],
          [-0.5, 0.5],
          CHROME,
        );
        batch.addGeometry(
          ball(0.15, 0.15, 0.15, 10).translate(side * 0.42, 0.62, -1.12),
          CHROME,
        );
        batch.addGeometry(
          longBar(0.12, 0.05).translate(side * 0.42, 0.62, -1.24),
          HEADLAMP,
        );
        batch.addGeometry(
          ball(0.09, 0.09, 0.09, 8).translate(side * 0.68, 0.5, 1.21),
          TAIL_LAMP,
        );
      }
      for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) {
        batch.addBox([x - 0.03, x + 0.03], [0.34, 0.62], [-1.28, -1.2], CHROME);
      }
    });
    this.addPart('chassis', body, this.bodyTilt, 0, 0, 0);

    const bumper = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.CapsuleGeometry(0.065, 1.35, 3, 8).rotateZ(Math.PI / 2),
        CHROME,
      );
      for (const x of [-0.36, 0.36]) {
        batch.addGeometry(
          new THREE.CapsuleGeometry(0.055, 0.16, 2, 6).translate(x, 0.03, 0),
          CHROME,
        );
      }
    });
    this.addPart('bumper_front', bumper, this.bodyTilt, 0, 0.31, -1.31);
    this.addPart('bumper_rear', bumper, this.bodyTilt, 0, 0.31, 1.31);

    const key = this.buildGeometry(addWindUpKey);
    this.key = this.addPart('key', key, this.bodyTilt, 0, 0.74, 1.06);

    const wheel = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.TorusGeometry(0.22, 0.1, 6, 14).rotateY(Math.PI / 2),
        TYRE,
      );
      batch.addGeometry(crossBar(0.2, 0.19), CREAM);
      batch.addGeometry(crossBar(0.1, 0.22, 10), paint);
    });
    this.frontLeftWheel = this.addPart(
      'wheel_fl',
      wheel,
      this.root,
      -0.72,
      0.32,
      -0.82,
    );
    this.frontRightWheel = this.addPart(
      'wheel_fr',
      wheel,
      this.root,
      0.72,
      0.32,
      -0.82,
    );
    this.addPart('wheel_rl', wheel, this.root, -0.72, 0.32, 0.82);
    this.addPart('wheel_rr', wheel, this.root, 0.72, 0.32, 0.82);
  }

  protected animate(driven: number, car: CarSnapshot): void {
    const wheelAngle = -car.steer * 0.45;
    this.frontLeftWheel.rotation.y = wheelAngle;
    this.frontRightWheel.rotation.y = wheelAngle;
    this.key.rotation.z = -driven * KEY_TURN;
  }
}
