import * as THREE from 'three';
import { CarVisualRig } from '../CarVisualRig';
import { ball, crossBar, longBar } from './shapes';

const GREEN = new THREE.Color(0x3f7449);
const RED = new THREE.Color(0xb93a2b);
const CREAM = new THREE.Color(0xeadbb4);
const BLACK = new THREE.Color(0x2b2826);
const GLASS = new THREE.Color(0x35525c);
const STEEL = new THREE.Color(0xb9b6ab);
const BRASS = new THREE.Color(0xdcbc62);
const LAMP = new THREE.Color(0xfff0b8);
const TAIL_LAMP = new THREE.Color(0xd8321f);

const WHEEL_RADIUS = 0.36;
const AXLES = [-0.74, 0, 0.74];
/** Coupling rods go round this far from the middle of the wheels. */
const CRANK_RADIUS = 0.16;
/** Slower than real wheels, so that the eye can follow [rad per metre]. */
const CRANK_TURN = 1.1;

/** Wooden steam engine whose rods go round as it chuffs along. */
export class SteamEngineRig extends CarVisualRig {
  readonly key: THREE.Object3D;
  readonly gripHeight = 2;
  private readonly engine: THREE.Mesh;
  private readonly rods: THREE.Mesh;

  constructor() {
    super(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }),
    );

    const engine = this.buildGeometry((batch) => {
      batch.addBox([-0.4, 0.4], [0.4, 0.66], [-1.2, 1.2], BLACK);
      batch.addBox([-0.64, 0.64], [0.72, 0.79], [-1.2, 1.2], RED);
      for (const end of [-1, 1]) {
        const beam = end * 1.24;
        batch.addBox(
          [-0.62, 0.62],
          [0.44, 0.72],
          [beam - 0.05, beam + 0.05],
          RED,
        );
        for (const x of [-0.4, 0.4]) {
          batch.addGeometry(
            longBar(0.12, 0.1, 10).translate(x, 0.58, end * 1.33),
            STEEL,
          );
          batch.addGeometry(
            longBar(0.075, 0.08, 8).translate(x, 0.88, end * 1.17),
            end < 0 ? LAMP : TAIL_LAMP,
          );
        }
      }

      batch.addGeometry(longBar(0.4, 1.3, 20).translate(0, 1.12, -0.3), GREEN);
      for (const z of [-0.6, -0.25, 0.1]) {
        batch.addGeometry(
          longBar(0.415, 0.06, 20).translate(0, 1.12, z),
          BRASS,
        );
      }
      batch.addGeometry(
        longBar(0.43, 0.32, 20).translate(0, 1.12, -1.05),
        BLACK,
      );
      batch.addGeometry(
        longBar(0.32, 0.05, 16).translate(0, 1.12, -1.22),
        STEEL,
      );
      batch.addGeometry(
        ball(0.06, 0.06, 0.06, 8).translate(0, 1.12, -1.25),
        RED,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(0.17, 0.12, 0.46, 12).translate(
          0,
          1.73,
          -1.02,
        ),
        BLACK,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(0.23, 0.2, 0.1, 12).translate(
          0,
          1.98,
          -1.02,
        ),
        BRASS,
      );
      batch.addGeometry(ball(0.2, 0.22, 0.2).translate(0, 1.52, -0.3), BRASS);

      // Each window is one box through the whole cab
      batch.addBox([-0.58, 0.58], [0.79, 1.72], [0.32, 1.14], RED);
      batch.addBox([-0.59, 0.59], [1.2, 1.62], [0.48, 0.98], CREAM);
      batch.addBox([-0.6, 0.6], [1.25, 1.57], [0.53, 0.93], GLASS);
      batch.addBox([-0.4, 0.4], [1.16, 1.6], [0.31, 1.15], CREAM);
      batch.addBox([-0.35, 0.35], [1.21, 1.55], [0.3, 1.16], GLASS);
      batch.addGeometry(
        new THREE.CylinderGeometry(
          0.72,
          0.72,
          1.08,
          14,
          1,
          false,
          Math.PI / 2,
          Math.PI,
        )
          .rotateX(Math.PI / 2)
          .scale(1, 0.29, 1)
          .translate(0, 1.71, 0.73),
        CREAM,
      );
    });
    this.engine = this.addPart('chassis', engine, this.bodyTilt, 0, 0, 0);
    this.key = this.createKey(this.engine, 0, 1, 1.14);

    const wheels = this.buildGeometry((batch) => {
      for (const z of AXLES) {
        for (const side of [-1, 1]) {
          const at: [number, number, number] = [side * 0.54, WHEEL_RADIUS, z];
          batch.addGeometry(
            crossBar(WHEEL_RADIUS, 0.14, 16).translate(...at),
            STEEL,
          );
          batch.addGeometry(crossBar(0.29, 0.17).translate(...at), RED);
          batch.addGeometry(crossBar(0.09, 0.2, 8).translate(...at), BRASS);
        }
      }
    });
    this.addPart('wheels', wheels, this.root, 0, 0, 0);

    const rods = this.buildGeometry((batch) => {
      for (const side of [-1, 1]) {
        const x = side * 0.69;
        batch.addBox([x - 0.03, x + 0.03], [-0.05, 0.05], [-0.8, 0.8], STEEL);
        for (const z of AXLES) {
          batch.addGeometry(crossBar(0.075, 0.1, 8).translate(x, 0, z), BRASS);
        }
      }
    });
    this.rods = this.addPart(
      'rods',
      rods,
      this.root,
      0,
      WHEEL_RADIUS,
      0,
      false,
    );
  }

  protected animate(driven: number): void {
    const turn = driven * CRANK_TURN;
    const crankY = Math.cos(turn) * CRANK_RADIUS;
    this.rods.position.y = WHEEL_RADIUS + crankY;
    this.rods.position.z = -Math.sin(turn) * CRANK_RADIUS;
    this.engine.position.y = Math.abs(crankY) * 0.25;
  }
}
