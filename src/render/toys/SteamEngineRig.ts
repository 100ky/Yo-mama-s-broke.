import * as THREE from 'three';
import type { CarSnapshot } from '../../sim/types';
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
const SMOKE_PUFFS = 10;

/** Wooden steam engine whose rods turn and chimney puffs smoke (no wind-up key). */
export class SteamEngineRig extends CarVisualRig {
  readonly key = null;
  readonly starter: THREE.Object3D;
  readonly starterKind = 'steam' as const;
  readonly gripHeight = 2;
  private readonly engine: THREE.Mesh;
  private readonly chimneyMesh: THREE.Mesh;
  private readonly rods: THREE.Mesh;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeGeometry: THREE.BufferGeometry;
  private readonly smokeMaterial: THREE.MeshLambertMaterial;
  private readonly smokeMatrix = new THREE.Matrix4();
  private readonly smokePos = new THREE.Vector3();
  private readonly smokeQuat = new THREE.Quaternion();
  private readonly smokeScale = new THREE.Vector3();
  private smokePhase = 0;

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

      // Each window is one box through the whole cab
      batch.addBox([-0.58, 0.58], [0.79, 1.72], [0.32, 1.14], RED);
      batch.addBox([-0.59, 0.59], [1.2, 1.62], [0.48, 0.98], CREAM);
      batch.addBox([-0.6, 0.6], [1.25, 1.57], [0.53, 0.93], GLASS);
      batch.addBox([-0.4, 0.4], [1.16, 1.6], [0.31, 1.15], CREAM);
      batch.addBox([-0.35, 0.35], [1.21, 1.55], [0.3, 1.16], GLASS);
    });
    this.engine = this.addPart('chassis', engine, this.bodyTilt, 0, 0, 0);

    const dome = this.buildGeometry((batch) => {
      batch.addGeometry(ball(0.2, 0.22, 0.2), BRASS);
    });
    this.starter = this.addPart(
      'dome',
      dome,
      this.engine,
      0,
      1.52,
      -0.3,
      false,
    );

    const chimney = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.CylinderGeometry(0.17, 0.12, 0.46, 12),
        BLACK,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(0.23, 0.2, 0.1, 12).translate(0, 0.25, 0),
        BRASS,
      );
    });
    this.chimneyMesh = this.addPart(
      'chimney',
      chimney,
      this.engine,
      0,
      1.73,
      -1.02,
      false,
    );

    const roof = this.buildGeometry((batch) => {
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
          .scale(1, 0.29, 1),
        CREAM,
      );
    });
    const roofMesh = this.addPart(
      'roof',
      roof,
      this.engine,
      0,
      1.71,
      0.73,
      false,
    );

    const cowcatcher = this.buildGeometry((batch) => {
      for (let i = -2; i <= 2; i += 1) {
        const x = i * 0.2;
        batch.addGeometry(
          new THREE.BoxGeometry(0.08, 0.34, 0.32)
            .rotateX(0.45)
            .translate(x, 0, 0),
          i % 2 === 0 ? RED : CREAM,
        );
      }
      batch.addBox([-0.54, 0.54], [-0.17, -0.1], [-0.16, 0.14], STEEL);
    });
    const cowcatcherMesh = this.addPart(
      'cowcatcher',
      cowcatcher,
      this.engine,
      0,
      0.34,
      -1.38,
      false,
    );

    // Rising white smoke puffs above the chimney
    this.smokeGeometry = new THREE.IcosahedronGeometry(0.24, 1);
    this.smokeMaterial = new THREE.MeshLambertMaterial({
      color: 0xf4f1ea,
      transparent: true,
      opacity: 0.72,
    });
    this.smokeMesh = new THREE.InstancedMesh(
      this.smokeGeometry,
      this.smokeMaterial,
      SMOKE_PUFFS,
    );
    this.smokeMesh.name = 'steam_smoke';
    this.smokeMesh.frustumCulled = false;
    this.engine.add(this.smokeMesh);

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

    this.registerDetachable(this.chimneyMesh);
    this.registerDetachable(roofMesh);
    this.registerDetachable(this.rods);
    this.registerDetachable(cowcatcherMesh);
  }

  protected animate(driven: number, car: CarSnapshot, dt: number): void {
    const turn = driven * CRANK_TURN;
    const crankY = Math.cos(turn) * CRANK_RADIUS;
    this.rods.position.y = WHEEL_RADIUS + crankY;
    this.rods.position.z = -Math.sin(turn) * CRANK_RADIUS;
    this.engine.position.y = Math.abs(crankY) * 0.25;

    this.smokePhase += dt * 60 * (0.018 + Math.min(0.06, car.speed * 0.0022));
    const hasChimney = this.chimneyMesh.visible;
    const baseY = hasChimney ? 2.02 : 1.56;
    const driftBack = 0.25 + Math.min(2.6, car.speed * 0.1);
    for (let i = 0; i < SMOKE_PUFFS; i += 1) {
      const life = (this.smokePhase + i / SMOKE_PUFFS) % 1;
      const sway = Math.sin(life * 7 + i * 1.7) * 0.18 * life;
      const scale =
        Math.sin(Math.PI * life) *
        (hasChimney ? 0.55 + life * 1.25 : 0.35 + life * 0.6);
      this.smokePos.set(sway, baseY + life * 1.75, -1.02 + life * driftBack);
      this.smokeScale.setScalar(Math.max(0.01, scale));
      this.smokeMatrix.compose(this.smokePos, this.smokeQuat, this.smokeScale);
      this.smokeMesh.setMatrixAt(i, this.smokeMatrix);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
  }

  override dispose(): void {
    this.smokeMesh.dispose();
    this.smokeGeometry.dispose();
    this.smokeMaterial.dispose();
    super.dispose();
  }
}
