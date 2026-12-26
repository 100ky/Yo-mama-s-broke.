import * as THREE from 'three';
import type { WorldSnapshot } from '../sim/types';
import { SceneryBatch } from './SceneryBatch';

const MAX_BOXES = 16;
const MAX_PARTS = 24;
const MAX_MARBLES = 24;
const MAX_LEGOS = 24;

const BOX_YELLOW = new THREE.Color(0xffc824);
const BOX_RED = new THREE.Color(0xd9382a);
const BRASS = new THREE.Color(0xe0a938);
const STEEL = new THREE.Color(0xc8cfd8);
const LEGO_RED = new THREE.Color(0xd63227);
const LEGO_YELLOW = new THREE.Color(0xf6c324);

function createQuestionBoxTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffc824';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#d9382a';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, size - 14, size - 14);
    ctx.fillStyle = '#1f2857';
    ctx.font = 'bold 88px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', size / 2, size / 2 + 6);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createScrewGeometry(): THREE.BufferGeometry {
  const batch = new SceneryBatch();
  batch.addGeometry(
    new THREE.CylinderGeometry(0.14, 0.14, 0.62, 8).rotateZ(Math.PI / 2),
    BRASS,
  );
  batch.addGeometry(
    new THREE.CylinderGeometry(0.29, 0.29, 0.16, 10)
      .rotateZ(Math.PI / 2)
      .translate(-0.34, 0, 0),
    BRASS,
  );
  batch.addBox([-0.46, -0.4], [-0.05, 0.05], [-0.22, 0.22], BOX_RED);
  return batch.build();
}

function createNutGeometry(): THREE.BufferGeometry {
  const batch = new SceneryBatch();
  batch.addGeometry(
    new THREE.CylinderGeometry(0.32, 0.32, 0.22, 6).rotateX(Math.PI / 2),
    STEEL,
  );
  batch.addGeometry(new THREE.TorusGeometry(0.18, 0.08, 6, 6), STEEL);
  return batch.build();
}

function createLegoGeometry(): THREE.BufferGeometry {
  const batch = new SceneryBatch();
  batch.addBox([-0.68, 0.68], [-0.26, 0.22], [-0.68, 0.68], LEGO_RED);
  for (const x of [-0.34, 0.34]) {
    for (const z of [-0.34, 0.34]) {
      batch.addGeometry(
        new THREE.CylinderGeometry(0.18, 0.18, 0.18, 10).translate(x, 0.31, z),
        LEGO_YELLOW,
      );
    }
  }
  return batch.build();
}

/** Instanced rendering for mystery boxes, screws, nuts, marbles, and bricks. */
export class PickupsView {
  readonly root = new THREE.Group();
  private readonly boxes: THREE.InstancedMesh;
  private readonly screws: THREE.InstancedMesh;
  private readonly nuts: THREE.InstancedMesh;
  private readonly marbles: THREE.InstancedMesh;
  private readonly legos: THREE.InstancedMesh;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  private readonly marbleColor = new THREE.Color();
  private time = 0;

  constructor() {
    this.root.name = 'pickups_view';

    const boxGeo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
    const boxTex = createQuestionBoxTexture();
    const boxMat = new THREE.MeshLambertMaterial({ map: boxTex });
    this.ownedGeometries.push(boxGeo);
    this.ownedMaterials.push(boxMat);
    this.ownedTextures.push(boxTex);
    this.boxes = this.createMesh('item_boxes', boxGeo, boxMat, MAX_BOXES);

    const screwGeo = createScrewGeometry();
    const partMat = new THREE.MeshPhongMaterial({
      vertexColors: true,
      shininess: 65,
    });
    this.ownedGeometries.push(screwGeo);
    this.ownedMaterials.push(partMat);
    this.screws = this.createMesh('screws', screwGeo, partMat, MAX_PARTS);

    const nutGeo = createNutGeometry();
    this.ownedGeometries.push(nutGeo);
    this.nuts = this.createMesh('nuts', nutGeo, partMat, MAX_PARTS);

    const marbleGeo = new THREE.SphereGeometry(0.45, 12, 10);
    const marbleMat = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      shininess: 90,
    });
    this.ownedGeometries.push(marbleGeo);
    this.ownedMaterials.push(marbleMat);
    this.marbles = this.createMesh(
      'marbles',
      marbleGeo,
      marbleMat,
      MAX_MARBLES,
    );

    const legoGeo = createLegoGeometry();
    const legoMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.ownedGeometries.push(legoGeo);
    this.ownedMaterials.push(legoMat);
    this.legos = this.createMesh('legos', legoGeo, legoMat, MAX_LEGOS);
  }

  private createMesh(
    name: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    maxCount: number,
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, maxCount);
    mesh.name = name;
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  sync({ pickups, hazards }: WorldSnapshot, dt: number): void {
    this.time += dt;
    const t = this.time;

    let boxCount = 0;
    let screwCount = 0;
    let nutCount = 0;

    for (const pickup of pickups) {
      if (!pickup.active) continue;
      const bob = Math.sin(t * 3.5 + pickup.id) * 0.2;
      this.position.set(
        pickup.position.x,
        pickup.position.y + bob,
        pickup.position.z,
      );
      if (pickup.kind === 'item-box') {
        if (boxCount >= MAX_BOXES) continue;
        this.euler.set(
          0.55 + Math.sin(t * 1.4 + pickup.id) * 0.12,
          t * 2 + pickup.id,
          0.45,
        );
        this.quaternion.setFromEuler(this.euler);
        this.scale.setScalar(1 + Math.sin(t * 4 + pickup.id) * 0.05);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        this.boxes.setMatrixAt(boxCount++, this.matrix);
      } else if (pickup.kind === 'screw') {
        if (screwCount >= MAX_PARTS) continue;
        this.euler.set(0.25, t * 2.8 + pickup.id, 0.35);
        this.quaternion.setFromEuler(this.euler);
        this.scale.setScalar(1.25);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        this.screws.setMatrixAt(screwCount++, this.matrix);
      } else {
        if (nutCount >= MAX_PARTS) continue;
        this.euler.set(0.3, t * 3.1 + pickup.id, 0.2);
        this.quaternion.setFromEuler(this.euler);
        this.scale.setScalar(1.25);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        this.nuts.setMatrixAt(nutCount++, this.matrix);
      }
    }

    this.boxes.count = boxCount;
    this.screws.count = screwCount;
    this.nuts.count = nutCount;
    if (boxCount > 0) this.boxes.instanceMatrix.needsUpdate = true;
    if (screwCount > 0) this.screws.instanceMatrix.needsUpdate = true;
    if (nutCount > 0) this.nuts.instanceMatrix.needsUpdate = true;

    let marbleCount = 0;
    let legoCount = 0;
    for (const hazard of hazards) {
      this.position.set(
        hazard.position.x,
        hazard.position.y,
        hazard.position.z,
      );
      if (hazard.kind === 'lego') {
        if (legoCount >= MAX_LEGOS) continue;
        this.euler.set(0, hazard.yaw, 0);
        this.quaternion.setFromEuler(this.euler);
        this.scale.setScalar(1);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        this.legos.setMatrixAt(legoCount++, this.matrix);
      } else {
        if (marbleCount >= MAX_MARBLES) continue;
        this.euler.set(t * 14, hazard.yaw, 0);
        this.quaternion.setFromEuler(this.euler);
        this.scale.setScalar(1);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        this.marbleColor.setHex(
          hazard.kind === 'homing-marble' ? 0xf2382c : 0x3ec6e8,
        );
        this.marbles.setColorAt(marbleCount, this.marbleColor);
        this.marbles.setMatrixAt(marbleCount++, this.matrix);
      }
    }

    this.marbles.count = marbleCount;
    this.legos.count = legoCount;
    if (marbleCount > 0) {
      this.marbles.instanceMatrix.needsUpdate = true;
      if (this.marbles.instanceColor) {
        this.marbles.instanceColor.needsUpdate = true;
      }
    }
    if (legoCount > 0) this.legos.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.boxes.dispose();
    this.screws.dispose();
    this.nuts.dispose();
    this.marbles.dispose();
    this.legos.dispose();
    for (const geometry of this.ownedGeometries) geometry.dispose();
    for (const material of this.ownedMaterials) material.dispose();
    for (const texture of this.ownedTextures) texture.dispose();
  }
}

export { BOX_YELLOW };
