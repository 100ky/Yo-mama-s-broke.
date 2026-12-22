import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarSnapshot } from '../sim/types';
import { SceneryBatch } from './SceneryBatch';
import { createTinCarTexture } from './textures';

const WHITE = new THREE.Color(0xffffff);
const CREAM = new THREE.Color(0xeadbb4);
const CHROME = new THREE.Color(0xd2cfc4);
const BRASS = new THREE.Color(0xdcbc62);
const TYRE = new THREE.Color(0x2b2826);
const HEADLAMP = new THREE.Color(0xfff0b8);
const TAIL_LAMP = new THREE.Color(0xd8321f);

const BODY_WIDTH = 1.24;
/** How far the wind-up key turns while the car drives one metre [rad]. */
const KEY_TURN = 0.35;

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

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

/**
 * Tin wind-up car from an old toy box. All nodes keep uniform (1, 1, 1) scale,
 * so scene.attach() works cleanly for future debris detachment.
 */
export class CarVisualRig {
  readonly root = new THREE.Group();
  private readonly bodyTilt = new THREE.Group();
  private readonly key: THREE.Mesh;
  private readonly frontLeftWheel: THREE.Mesh;
  private readonly frontRightWheel: THREE.Mesh;
  private readonly texture: THREE.Texture;
  private readonly material: THREE.Material;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  constructor(paintColor = 0xb23a2e) {
    this.root.name = 'car_root';
    this.bodyTilt.name = 'car_body_tilt';
    this.root.add(this.bodyTilt);

    const paint = new THREE.Color(paintColor);
    this.texture = createTinCarTexture(paint);
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      vertexColors: true,
      roughness: 0.35,
      metalness: 0.1,
    });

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
          new THREE.SphereGeometry(0.15, 12, 8).translate(
            side * 0.42,
            0.62,
            -1.12,
          ),
          CHROME,
        );
        batch.addGeometry(
          new THREE.CylinderGeometry(0.12, 0.12, 0.05, 14)
            .rotateX(Math.PI / 2)
            .translate(side * 0.42, 0.62, -1.24),
          HEADLAMP,
        );
        batch.addGeometry(
          new THREE.SphereGeometry(0.09, 10, 8).translate(
            side * 0.68,
            0.5,
            1.21,
          ),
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

    const key = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8)
          .rotateX(Math.PI / 2)
          .translate(0, 0, 0.2),
        BRASS,
      );
      batch.addBox([-0.14, 0.14], [-0.09, 0.09], [0.38, 0.48], BRASS);
      for (const x of [-0.32, 0.32]) {
        batch.addGeometry(
          new THREE.TorusGeometry(0.2, 0.075, 6, 16)
            .scale(1, 1, 0.7)
            .translate(x, 0, 0.43),
          BRASS,
        );
      }
    });
    this.key = this.addPart('key', key, this.bodyTilt, 0, 0.74, 1.06);

    const wheel = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.TorusGeometry(0.22, 0.1, 8, 18).rotateY(Math.PI / 2),
        TYRE,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(0.2, 0.2, 0.19, 16).rotateZ(Math.PI / 2),
        CREAM,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(0.1, 0.1, 0.22, 12).rotateZ(Math.PI / 2),
        paint,
      );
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

  private buildGeometry(
    fill: (batch: SceneryBatch) => void,
  ): THREE.BufferGeometry {
    const batch = new SceneryBatch();
    fill(batch);
    const geometry = batch.build();
    this.ownedGeometries.push(geometry);
    return geometry;
  }

  private addPart(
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

    const wheelAngle = -curr.steer * 0.45;
    this.frontLeftWheel.rotation.y = wheelAngle;
    this.frontRightWheel.rotation.y = wheelAngle;

    const driven = prev.progress + (curr.progress - prev.progress) * alpha;
    this.key.rotation.z = -driven * KEY_TURN;
  }

  dispose(): void {
    for (const geometry of this.ownedGeometries) {
      geometry.dispose();
    }
    this.material.dispose();
    this.texture.dispose();
  }
}
