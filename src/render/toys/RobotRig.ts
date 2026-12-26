import * as THREE from 'three';
import { CarVisualRig } from '../CarVisualRig';
import { ball, crossBar, longBar } from './shapes';

const TIN = new THREE.Color(0x6f95a3);
const TIN_LIGHT = new THREE.Color(0x9db9bf);
const STEEL = new THREE.Color(0xc3c0b5);
const RED = new THREE.Color(0xc23a28);
const MUSTARD = new THREE.Color(0xe0a72f);
const GREEN = new THREE.Color(0x5e9a55);
const CREAM = new THREE.Color(0xeadfc0);
const BLACK = new THREE.Color(0x2b2826);

const HIP_HEIGHT = 0.66;
/** Walk cycle [rad per metre driven]. */
const WALK = 0.9;

/**
 * Tin robot from the space age, marching on a spring. Like all opponents it is
 * low enough for the chase camera to see the player's car over it.
 */
export class RobotRig extends CarVisualRig {
  readonly key = null;
  readonly starter: THREE.Object3D;
  readonly starterKind = 'switch' as const;
  readonly gripHeight = 2.05;
  private readonly torso: THREE.Mesh;
  private readonly switchLever: THREE.Mesh;
  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;
  private readonly leftLeg: THREE.Mesh;
  private readonly rightLeg: THREE.Mesh;

  constructor() {
    super(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.35,
        metalness: 0.15,
      }),
    );

    const torso = this.buildGeometry((batch) => {
      batch.addBox([-0.44, 0.44], [-0.1, 0], [-0.3, 0.3], STEEL);
      batch.addBox([-0.6, 0.6], [0, 0.78], [-0.42, 0.42], TIN);
      batch.addBox([-0.46, 0.46], [0.1, 0.68], [-0.44, 0.44], CREAM);
      batch.addGeometry(longBar(0.15, 0.9).translate(-0.2, 0.46, 0), STEEL);
      batch.addBox([-0.22, -0.18], [0.46, 0.58], [-0.46, -0.45], RED);
      [RED, MUSTARD, GREEN].forEach((paint, i) => {
        batch.addGeometry(
          longBar(0.055, 0.04, 8).translate(0.08 + i * 0.14, 0.52, -0.45),
          paint,
        );
      });
      batch.addBox([0.04, 0.4], [0.2, 0.34], [-0.45, -0.44], BLACK);

      batch.addGeometry(
        new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10).translate(0, 0.81, 0),
        STEEL,
      );
      batch.addBox([-0.4, 0.4], [0.84, 1.29], [-0.34, 0.34], TIN_LIGHT);
      for (const side of [-1, 1]) {
        batch.addGeometry(
          longBar(0.13, 0.04, 12).translate(side * 0.18, 1.12, -0.35),
          CREAM,
        );
        batch.addGeometry(
          longBar(0.085, 0.07, 10).translate(side * 0.18, 1.12, -0.36),
          RED,
        );
        batch.addGeometry(
          crossBar(0.13, 0.1, 10).translate(side * 0.44, 1.08, 0),
          RED,
        );
      }
      for (const y of [0.88, 0.93, 0.98]) {
        batch.addBox([-0.22, 0.22], [y, y + 0.03], [-0.35, 0.35], BLACK);
      }
    });
    this.torso = this.addPart(
      'chassis',
      torso,
      this.bodyTilt,
      0,
      HIP_HEIGHT,
      0,
    );
    const antenna = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6).translate(0, 0.1, 0),
        STEEL,
      );
      batch.addGeometry(ball(0.08, 0.08, 0.08, 8).translate(0, 0.22, 0), RED);
    });
    const antennaMesh = this.addPart(
      'antenna',
      antenna,
      this.torso,
      0,
      1.28,
      0,
      false,
    );

    // Retro ON/OFF toggle switch plate on the back
    const switchPlate = this.buildGeometry((batch) => {
      batch.addBox([-0.24, 0.24], [-0.2, 0.2], [-0.04, 0.08], STEEL);
      batch.addBox([-0.14, 0.14], [-0.11, 0.11], [0.06, 0.11], BLACK);
      batch.addGeometry(
        longBar(0.04, 0.05, 8).translate(0.16, 0.11, 0.08),
        GREEN,
      );
      batch.addGeometry(
        longBar(0.04, 0.05, 8).translate(0.16, -0.11, 0.08),
        RED,
      );
    });
    this.addPart('switch_plate', switchPlate, this.torso, 0, 0.44, 0.43, false);

    const lever = this.buildGeometry((batch) => {
      batch.addGeometry(
        new THREE.CylinderGeometry(0.035, 0.03, 0.22, 8)
          .rotateX(Math.PI / 2)
          .translate(0, 0, 0.12),
        STEEL,
      );
      batch.addGeometry(
        ball(0.075, 0.075, 0.075, 8).translate(0, 0, 0.24),
        RED,
      );
    });
    this.switchLever = this.addPart(
      'switch_lever',
      lever,
      this.torso,
      0,
      0.44,
      0.5,
      false,
    );
    this.starter = this.switchLever;

    const battery = this.buildGeometry((batch) => {
      batch.addBox([-0.32, 0.32], [-0.14, 0.14], [-0.1, 0.12], MUSTARD);
      batch.addBox([-0.34, 0.34], [0.06, 0.1], [-0.11, 0.13], RED);
      batch.addBox([-0.2, -0.12], [0.14, 0.19], [-0.04, 0.04], STEEL);
      batch.addBox([0.12, 0.2], [0.14, 0.19], [-0.04, 0.04], STEEL);
    });
    const batteryMesh = this.addPart(
      'battery',
      battery,
      this.torso,
      0,
      0.1,
      0.5,
      false,
    );

    const arm = this.buildGeometry((batch) => {
      batch.addGeometry(ball(0.19, 0.19, 0.19, 10), TIN_LIGHT);
      batch.addGeometry(
        new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10).translate(0, -0.27, 0),
        STEEL,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(0.13, 0.13, 0.14, 10).translate(0, -0.51, 0),
        RED,
      );
      batch.addGeometry(
        new THREE.TorusGeometry(0.12, 0.045, 5, 10, Math.PI * 1.5)
          .rotateZ(Math.PI * 1.75)
          .translate(0, -0.69, 0),
        STEEL,
      );
    });
    this.leftArm = this.addPart('arm_l', arm, this.torso, -0.76, 0.6, 0);
    this.rightArm = this.addPart('arm_r', arm, this.torso, 0.76, 0.6, 0);

    const leg = this.buildGeometry((batch) => {
      batch.addBox([-0.24, 0.24], [0, 0.24], [-0.78, 0.6], RED);
      batch.addBox([-0.17, 0.17], [0.24, HIP_HEIGHT], [-0.2, 0.2], STEEL);
      batch.addBox([-0.19, 0.19], [0.36, 0.45], [-0.22, 0.22], TIN);
    });
    this.leftLeg = this.addPart('leg_l', leg, this.root, -0.32, 0, 0);
    this.rightLeg = this.addPart('leg_r', leg, this.root, 0.32, 0, 0);

    this.registerDetachable(antennaMesh);
    this.registerDetachable(this.leftArm);
    this.registerDetachable(this.rightArm);
    this.registerDetachable(batteryMesh);
  }

  protected animate(driven: number): void {
    const isOn = this.windUp >= 0.5 || driven > 0.1;
    this.switchLever.rotation.x = isOn ? -0.55 : 0.55;
    const stride = Math.sin(driven * WALK);
    this.leftLeg.position.z = stride * 0.24;
    this.rightLeg.position.z = -stride * 0.24;
    this.leftArm.rotation.x = 0.3 + stride * 0.55;
    this.rightArm.rotation.x = 0.3 - stride * 0.55;
    this.torso.rotation.y = stride * 0.09;
  }
}
