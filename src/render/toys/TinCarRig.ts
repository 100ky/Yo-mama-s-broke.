import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarSnapshot } from '../../sim/types';
import { CarVisualRig } from '../CarVisualRig';
import { ball, crossBar, longBar } from './shapes';

const CREAM = new THREE.Color(0xf4e8c8);
const CHROME = new THREE.Color(0xdad8cf);
const TYRE = new THREE.Color(0x282524);
const HEADLAMP = new THREE.Color(0xfff1b0);
const TAIL_LAMP = new THREE.Color(0xd9321f);
const LEATHER = new THREE.Color(0x6e4326);
const SKIN = new THREE.Color(0xe6b68c);
const GLASS = new THREE.Color(0x88c9dc);
const DARK = new THREE.Color(0x3a2d27);

const BODY_WIDTH = 1.06;

/** Low classic open-cockpit tin roadster silhouette stretched across Z/X. */
function createRoadsterBody(): THREE.BufferGeometry {
  const outline = new THREE.Shape()
    .moveTo(-1.18, 0.28)
    .lineTo(1.16, 0.28)
    .quadraticCurveTo(1.3, 0.34, 1.24, 0.62)
    .quadraticCurveTo(1.14, 0.78, 0.85, 0.8)
    .lineTo(0.28, 0.79)
    .quadraticCurveTo(0.18, 0.68, 0.02, 0.64)
    .lineTo(-0.42, 0.64)
    .quadraticCurveTo(-0.62, 0.68, -0.7, 0.94)
    .quadraticCurveTo(-0.98, 0.98, -1.16, 0.78)
    .quadraticCurveTo(-1.3, 0.56, -1.18, 0.28);
  const bevel = 0.14;
  const shell = new THREE.ExtrudeGeometry(outline, {
    depth: BODY_WIDTH - bevel * 2,
    curveSegments: 6,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  });
  shell.translate(0, 0, bevel - BODY_WIDTH / 2).rotateY(Math.PI / 2);
  return toCreasedNormals(shell, 0.85);
}

/** Redesigned classic Czech open-cockpit tin racer on a wind-up key. */
export class TinCarRig extends CarVisualRig {
  readonly key: THREE.Object3D;
  readonly starter: THREE.Object3D;
  readonly starterKind = 'key' as const;
  readonly gripHeight = 1.3;
  private readonly frontLeftWheel: THREE.Mesh;
  private readonly frontRightWheel: THREE.Mesh;
  private readonly rearLeftWheel: THREE.Mesh;
  private readonly rearRightWheel: THREE.Mesh;
  private readonly driverHead: THREE.Mesh;

  constructor(paintColor = 0xc2382b) {
    const paint = new THREE.Color(paintColor);
    super(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.32,
        metalness: 0.18,
      }),
    );

    const body = this.buildGeometry((batch) => {
      batch.addGeometry(createRoadsterBody(), paint);

      // Twin cream racing stripes over nose and tail
      for (const x of [-0.14, 0.14]) {
        batch.addBox([x - 0.06, x + 0.06], [0.78, 0.82], [-1.14, -0.34], CREAM);
        batch.addBox([x - 0.06, x + 0.06], [0.92, 0.96], [0.68, 1.06], CREAM);
      }

      // Chrome radiator grille + badge
      batch.addBox([-0.34, 0.34], [0.34, 0.72], [-1.29, -1.2], CHROME);
      for (const x of [-0.22, -0.11, 0, 0.11, 0.22]) {
        batch.addBox([x - 0.025, x + 0.025], [0.36, 0.7], [-1.32, -1.28], DARK);
      }

      // Racing number roundels on both flanks
      for (const side of [-1, 1]) {
        batch.addGeometry(
          crossBar(0.22, 0.08, 14).translate(side * 0.56, 0.52, -0.58),
          CREAM,
        );
        batch.addGeometry(
          crossBar(0.16, 0.095, 12).translate(side * 0.565, 0.52, -0.58),
          DARK,
        );
        batch.addGeometry(
          crossBar(0.12, 0.11, 12).translate(side * 0.57, 0.52, -0.58),
          CREAM,
        );

        // Rounded mudguards over the chunky tires
        for (const z of [-0.82, 0.82]) {
          batch.addGeometry(
            new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2)
              .scale(0.28, 0.42, 0.5)
              .translate(side * 0.64, 0.34, z),
            paint,
          );
        }

        // Protruding round chrome headlamps
        batch.addGeometry(
          longBar(0.16, 0.2, 12).translate(side * 0.42, 0.66, -1.16),
          CHROME,
        );
        batch.addGeometry(
          longBar(0.125, 0.06, 12).translate(side * 0.42, 0.66, -1.27),
          HEADLAMP,
        );

        // Round rear tail lamps
        batch.addGeometry(
          ball(0.1, 0.1, 0.09, 8).translate(side * 0.44, 0.56, 1.24),
          TAIL_LAMP,
        );

        // Side chrome exhaust pipe
        batch.addGeometry(
          longBar(0.065, 0.92, 8).translate(side * 0.6, 0.27, 0.05),
          CHROME,
        );
      }

      // Cockpit floor, leather seat, and steering wheel
      batch.addBox([-0.4, 0.4], [0.46, 0.66], [-0.26, 0.56], LEATHER);
      batch.addBox([-0.38, 0.38], [0.64, 0.98], [0.36, 0.54], LEATHER);
      batch.addGeometry(
        new THREE.TorusGeometry(0.16, 0.032, 6, 12)
          .rotateX(0.55)
          .translate(0, 0.88, -0.18),
        DARK,
      );

      // Slanted vintage windshield
      batch.addGeometry(
        new THREE.BoxGeometry(0.86, 0.28, 0.05)
          .rotateX(-0.38)
          .translate(0, 0.9, -0.34),
        CREAM,
      );
      batch.addGeometry(
        new THREE.BoxGeometry(0.76, 0.2, 0.06)
          .rotateX(-0.38)
          .translate(0, 0.9, -0.34),
        GLASS,
      );

      // Roll hoop behind seat
      batch.addGeometry(
        new THREE.TorusGeometry(0.32, 0.05, 6, 12, Math.PI).translate(
          0,
          0.95,
          0.62,
        ),
        CHROME,
      );
    });
    this.addPart('chassis', body, this.bodyTilt, 0, 0, 0);

    // Cute wooden-peg racing driver with helmet & goggles
    const driver = this.buildGeometry((batch) => {
      batch.addGeometry(ball(0.24, 0.24, 0.24, 12), SKIN);
      batch.addGeometry(
        new THREE.SphereGeometry(
          0.265,
          12,
          8,
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.58,
        ).translate(0, 0.02, 0),
        paint,
      );
      batch.addGeometry(
        new THREE.TorusGeometry(0.255, 0.038, 5, 12)
          .rotateX(Math.PI / 2)
          .translate(0, 0.06, 0),
        CREAM,
      );
      for (const side of [-1, 1]) {
        batch.addGeometry(
          longBar(0.085, 0.07, 10).translate(side * 0.095, 0.05, -0.22),
          CHROME,
        );
        batch.addGeometry(
          longBar(0.065, 0.08, 10).translate(side * 0.095, 0.05, -0.225),
          GLASS,
        );
      }
    });
    this.driverHead = this.addPart(
      'driver',
      driver,
      this.bodyTilt,
      0,
      1.05,
      0.16,
      false,
    );

    const bumper = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.CapsuleGeometry(0.075, 1.38, 3, 8).rotateZ(Math.PI / 2),
        CHROME,
      );
      for (const x of [-0.36, 0.36]) {
        batch.addGeometry(
          new THREE.CapsuleGeometry(0.06, 0.2, 2, 6).translate(x, 0.03, 0),
          CHROME,
        );
      }
    });
    const frontBumper = this.addPart(
      'bumper_front',
      bumper,
      this.bodyTilt,
      0,
      0.3,
      -1.36,
      false,
    );
    const rearBumper = this.addPart(
      'bumper_rear',
      bumper,
      this.bodyTilt,
      0,
      0.3,
      1.32,
      false,
    );

    const keyMesh = this.createKey(this.bodyTilt, 0, 0.68, 1.16);
    this.key = keyMesh;
    this.starter = keyMesh;

    const wheel = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.TorusGeometry(0.24, 0.13, 8, 16).rotateY(Math.PI / 2),
        TYRE,
      );
      batch.addGeometry(crossBar(0.21, 0.24, 14), CREAM);
      batch.addGeometry(crossBar(0.11, 0.28, 10), paint);
      batch.addGeometry(crossBar(0.05, 0.31, 8), CHROME);
    });
    this.frontLeftWheel = this.addPart(
      'wheel_fl',
      wheel,
      this.root,
      -0.78,
      0.35,
      -0.82,
      false,
    );
    this.frontRightWheel = this.addPart(
      'wheel_fr',
      wheel,
      this.root,
      0.78,
      0.35,
      -0.82,
      false,
    );
    this.rearLeftWheel = this.addPart(
      'wheel_rl',
      wheel,
      this.root,
      -0.8,
      0.36,
      0.82,
      false,
    );
    this.rearRightWheel = this.addPart(
      'wheel_rr',
      wheel,
      this.root,
      0.8,
      0.36,
      0.82,
      false,
    );

    this.registerDetachable(frontBumper);
    this.registerDetachable(rearBumper);
    this.registerDetachable(this.frontRightWheel);
    this.registerDetachable(keyMesh);
  }

  protected animate(driven: number, car: CarSnapshot): void {
    const wheelAngle = -car.steer * 0.45;
    this.frontLeftWheel.rotation.y = wheelAngle;
    this.frontRightWheel.rotation.y = wheelAngle;
    const roll = -driven / 0.35;
    this.frontLeftWheel.rotation.x = roll;
    this.frontRightWheel.rotation.x = roll;
    this.rearLeftWheel.rotation.x = roll;
    this.rearRightWheel.rotation.x = roll;
    this.driverHead.rotation.y = -car.steer * 0.3;
  }
}
