import * as THREE from 'three';
import { CarVisualRig } from '../CarVisualRig';
import { ball, crossBar } from './shapes';

const YELLOW = new THREE.Color(0xf0b92e);
const WING = new THREE.Color(0xd98324);
const BEAK = new THREE.Color(0xe2601f);
const WHITE = new THREE.Color(0xf4ecd8);
const BLACK = new THREE.Color(0x26211f);
const SCARF = new THREE.Color(0x3f7f96);
const PLANK = new THREE.Color(0x5b8a49);
const WHEEL = new THREE.Color(0xbf3b2b);
const WOOD = new THREE.Color(0xd2a970);

const WHEEL_RADIUS = 0.32;
/** Waddling [rad per metre driven]. */
const WADDLE = 0.9;

/** Wooden duck on wheels that waddles and flaps once it is wound up. */
export class DuckRig extends CarVisualRig {
  readonly key: THREE.Object3D;
  readonly gripHeight = 2.1;
  private readonly duck: THREE.Mesh;
  private readonly leftWing: THREE.Mesh;
  private readonly rightWing: THREE.Mesh;
  private readonly frontAxle: THREE.Mesh;
  private readonly rearAxle: THREE.Mesh;

  constructor() {
    super(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
    );

    const plank = this.buildGeometry((batch) => {
      batch.addBox([-0.46, 0.46], [0.36, 0.5], [-1.16, 1.16], PLANK);
      batch.addGeometry(
        new THREE.TorusGeometry(0.08, 0.025, 5, 10)
          .rotateY(Math.PI / 2)
          .translate(0, 0.43, -1.23),
        WOOD,
      );
    });
    this.addPart('chassis', plank, this.bodyTilt, 0, 0, 0);

    const duck = this.buildGeometry((batch) => {
      batch.addGeometry(
        ball(0.62, 0.5, 0.95, 16).translate(0, 0.48, 0.12),
        YELLOW,
      );
      batch.addGeometry(
        new THREE.ConeGeometry(0.3, 0.8, 10)
          .scale(1, 1, 0.6)
          .rotateX(0.95)
          .translate(0, 0.76, 1.02),
        YELLOW,
      );
      batch.addGeometry(ball(0.34, 0.4, 0.36).translate(0, 0.84, -0.5), YELLOW);
      batch.addGeometry(
        ball(0.43, 0.38, 0.45, 14).translate(0, 1.17, -0.6),
        YELLOW,
      );
      batch.addGeometry(
        new THREE.TorusGeometry(0.33, 0.075, 6, 16)
          .rotateX(Math.PI / 2 + 0.2)
          .translate(0, 0.87, -0.54),
        SCARF,
      );
      batch.addGeometry(
        ball(0.24, 0.07, 0.32, 10).translate(0, 1.15, -1.1),
        BEAK,
      );
      batch.addGeometry(
        ball(0.18, 0.05, 0.22, 10).translate(0, 1.06, -1.03),
        BEAK,
      );
      for (const side of [-1, 1]) {
        batch.addGeometry(
          ball(0.06, 0.12, 0.12, 8).translate(side * 0.35, 1.26, -0.82),
          WHITE,
        );
        batch.addGeometry(
          ball(0.04, 0.07, 0.07, 8).translate(side * 0.39, 1.26, -0.85),
          BLACK,
        );
      }
    });
    this.duck = this.addPart('body', duck, this.bodyTilt, 0, 0.49, 0);

    this.key = this.createKey(this.duck, 0, 0.36, 1);

    const wing = this.buildGeometry((batch) => {
      batch.addGeometry(ball(0.07, 0.3, 0.56).translate(0, -0.24, 0.12), WING);
    });
    const addWing = (name: string, x: number) =>
      this.addPart(name, wing, this.duck, x, 0.73, 0.08, false);
    this.leftWing = addWing('wing_l', -0.56);
    this.rightWing = addWing('wing_r', 0.56);

    const axle = this.buildGeometry((batch) => {
      batch.addGeometry(crossBar(0.05, 1.3, 6), WOOD);
      for (const side of [-1, 1]) {
        const x = side * 0.62;
        batch.addGeometry(
          crossBar(WHEEL_RADIUS, 0.17, 18).translate(x, 0, 0),
          WHEEL,
        );
        batch.addGeometry(crossBar(0.12, 0.22, 10).translate(x, 0, 0), WHITE);
        // Dots that show how the wheel turns
        for (const y of [-0.21, 0.21]) {
          batch.addGeometry(crossBar(0.055, 0.19, 8).translate(x, y, 0), WHITE);
        }
      }
    });
    const addAxle = (name: string, z: number) =>
      this.addPart(name, axle, this.root, 0, WHEEL_RADIUS, z, false);
    this.frontAxle = addAxle('axle_front', -0.76);
    this.rearAxle = addAxle('axle_rear', 0.76);
  }

  protected animate(driven: number): void {
    this.duck.rotation.z = Math.sin(driven * WADDLE) * 0.09;
    const flap = 0.35 + Math.sin(driven * WADDLE * 2) * 0.3;
    this.leftWing.rotation.z = -flap;
    this.rightWing.rotation.z = flap;
    const rolled = -driven / WHEEL_RADIUS;
    this.frontAxle.rotation.x = rolled;
    this.rearAxle.rotation.x = rolled;
  }
}
