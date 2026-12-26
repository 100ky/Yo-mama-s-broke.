import * as THREE from 'three';
import { CarVisualRig } from '../CarVisualRig';
import { ball, crossBar } from './shapes';

const YELLOW = new THREE.Color(0xf6c536);
const YELLOW_SOFT = new THREE.Color(0xffe072);
const WING = new THREE.Color(0xe59226);
const BEAK = new THREE.Color(0xeb6a1f);
const WHITE = new THREE.Color(0xf8f2e2);
const BLACK = new THREE.Color(0x26211f);
const BLUSH = new THREE.Color(0xe87b6f);
const SAILOR_BLUE = new THREE.Color(0x2e6496);
const BOW_RED = new THREE.Color(0xd2382c);
const PLANK = new THREE.Color(0xcfa162);
const PLANK_TRIM = new THREE.Color(0x5b8e4c);
const WHEEL = new THREE.Color(0xc93a2b);
const WOOD = new THREE.Color(0xd9b076);

const WHEEL_RADIUS = 0.34;
/** Waddling [rad per metre driven]. */
const WADDLE = 0.85;

/** Redesigned classic Czech wooden pull-along duck with wind-up key. */
export class DuckRig extends CarVisualRig {
  readonly key: THREE.Object3D;
  readonly starter: THREE.Object3D;
  readonly starterKind = 'key' as const;
  readonly gripHeight = 2.05;
  private readonly duck: THREE.Mesh;
  private readonly leftWing: THREE.Mesh;
  private readonly rightWing: THREE.Mesh;
  private readonly frontAxle: THREE.Mesh;
  private readonly rearAxle: THREE.Mesh;

  constructor() {
    super(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }),
    );

    // Beveled wooden base cart with green side trim & brass pull ring
    const plank = this.buildGeometry((batch) => {
      batch.addBox([-0.5, 0.5], [0.36, 0.52], [-1.14, 1.14], PLANK);
      batch.addBox([-0.53, 0.53], [0.4, 0.48], [-1.1, 1.1], PLANK_TRIM);
      batch.addGeometry(
        new THREE.TorusGeometry(0.11, 0.032, 6, 12)
          .rotateY(Math.PI / 2)
          .translate(0, 0.44, -1.24),
        WOOD,
      );
    });
    this.addPart('chassis', plank, this.bodyTilt, 0, 0, 0);

    // Plump classic wooden duck with sailor cap, rosy cheeks, smiling bill & bow tie
    const duck = this.buildGeometry((batch) => {
      // Main rounded body & lighter chest
      batch.addGeometry(
        ball(0.66, 0.54, 0.92, 16).translate(0, 0.52, 0.1),
        YELLOW,
      );
      batch.addGeometry(
        ball(0.5, 0.42, 0.48, 12).translate(0, 0.5, -0.44),
        YELLOW_SOFT,
      );
      // Perky upturned tail
      batch.addGeometry(
        new THREE.ConeGeometry(0.32, 0.72, 10)
          .scale(1, 1, 0.65)
          .rotateX(0.95)
          .translate(0, 0.82, 0.98),
        YELLOW,
      );
      // Smooth curved neck and big friendly head
      batch.addGeometry(
        ball(0.36, 0.42, 0.38, 12).translate(0, 0.88, -0.46),
        YELLOW,
      );
      batch.addGeometry(
        ball(0.47, 0.44, 0.48, 16).translate(0, 1.24, -0.58),
        YELLOW,
      );

      // Cute blue-and-white sailor cap tilted slightly back
      batch.addGeometry(
        new THREE.CylinderGeometry(0.32, 0.28, 0.13, 14)
          .rotateX(-0.18)
          .translate(0, 1.66, -0.5),
        WHITE,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(0.3, 0.31, 0.08, 14)
          .rotateX(-0.18)
          .translate(0, 1.6, -0.51),
        SAILOR_BLUE,
      );
      batch.addGeometry(
        ball(0.08, 0.08, 0.08, 8).translate(0, 1.75, -0.49),
        BOW_RED,
      );

      // Scarf collar & red bow tie
      batch.addGeometry(
        new THREE.TorusGeometry(0.35, 0.075, 6, 16)
          .rotateX(Math.PI / 2 + 0.18)
          .translate(0, 0.89, -0.5),
        SAILOR_BLUE,
      );
      for (const side of [-1, 1]) {
        batch.addGeometry(
          ball(0.14, 0.085, 0.06, 8)
            .rotateZ(side * 0.25)
            .translate(side * 0.12, 0.87, -0.84),
          BOW_RED,
        );
      }
      batch.addGeometry(
        ball(0.06, 0.06, 0.06, 8).translate(0, 0.87, -0.86),
        BOW_RED,
      );

      // Broad smiling orange duckbill
      batch.addGeometry(
        ball(0.28, 0.085, 0.34, 12).translate(0, 1.18, -1.08),
        BEAK,
      );
      batch.addGeometry(
        ball(0.2, 0.065, 0.25, 10).translate(0, 1.07, -1.02),
        BEAK,
      );

      // Expressive eyes with catchlights + rosy cheeks
      for (const side of [-1, 1]) {
        batch.addGeometry(
          ball(0.095, 0.125, 0.11, 10).translate(side * 0.34, 1.32, -0.86),
          WHITE,
        );
        batch.addGeometry(
          ball(0.06, 0.08, 0.07, 8).translate(side * 0.38, 1.32, -0.9),
          BLACK,
        );
        batch.addGeometry(
          ball(0.024, 0.028, 0.025, 6).translate(side * 0.4, 1.35, -0.94),
          WHITE,
        );
        batch.addGeometry(
          ball(0.075, 0.055, 0.05, 8).translate(side * 0.39, 1.16, -0.84),
          BLUSH,
        );
      }
    });
    this.duck = this.addPart('body', duck, this.bodyTilt, 0, 0.49, 0);

    const keyMesh = this.createKey(this.duck, 0, 0.42, 0.98);
    this.key = keyMesh;
    this.starter = keyMesh;

    // Two-tone layered wooden wings on dowel pegs
    const wing = this.buildGeometry((batch) => {
      batch.addGeometry(
        ball(0.09, 0.32, 0.58, 12).translate(0, -0.22, 0.1),
        WING,
      );
      batch.addGeometry(
        ball(0.1, 0.16, 0.34, 10).translate(0, -0.18, 0.04),
        YELLOW_SOFT,
      );
      batch.addGeometry(crossBar(0.075, 0.22, 8).translate(0, -0.04, 0), WOOD);
    });
    const addWing = (name: string, x: number) =>
      this.addPart(name, wing, this.duck, x, 0.72, 0.08, false);
    this.leftWing = addWing('wing_l', -0.6);
    this.rightWing = addWing('wing_r', 0.6);

    const axle = this.buildGeometry((batch) => {
      batch.addGeometry(crossBar(0.055, 1.4, 6), WOOD);
      for (const side of [-1, 1]) {
        const x = side * 0.66;
        batch.addGeometry(
          crossBar(WHEEL_RADIUS, 0.19, 18).translate(x, 0, 0),
          WHEEL,
        );
        batch.addGeometry(crossBar(0.16, 0.22, 12).translate(x, 0, 0), WHITE);
        batch.addGeometry(crossBar(0.07, 0.25, 8).translate(x, 0, 0), YELLOW);
        // Flower-petal dots showing wheel rotation
        for (let d = 0; d < 4; d += 1) {
          const angle = (d * Math.PI) / 2;
          batch.addGeometry(
            crossBar(0.055, 0.21, 8).translate(
              x,
              Math.cos(angle) * 0.23,
              Math.sin(angle) * 0.23,
            ),
            WHITE,
          );
        }
      }
    });
    const addAxle = (name: string, z: number) =>
      this.addPart(name, axle, this.root, 0, WHEEL_RADIUS, z, false);
    this.frontAxle = addAxle('axle_front', -0.78);
    this.rearAxle = addAxle('axle_rear', 0.78);

    this.registerDetachable(this.leftWing);
    this.registerDetachable(this.rightWing);
    this.registerDetachable(this.rearAxle);
    this.registerDetachable(keyMesh);
  }

  protected animate(driven: number): void {
    this.duck.rotation.z = Math.sin(driven * WADDLE) * 0.085;
    const flap = 0.32 + Math.sin(driven * WADDLE * 2) * 0.28;
    this.leftWing.rotation.z = -flap;
    this.rightWing.rotation.z = flap;
    const rolled = -driven / WHEEL_RADIUS;
    this.frontAxle.rotation.x = rolled;
    this.rearAxle.rotation.x = rolled;
  }
}
