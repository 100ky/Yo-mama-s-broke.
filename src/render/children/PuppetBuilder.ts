import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SceneryBatch } from '../SceneryBatch';

/**
 * Puts a jointed figure together. Every part is fixed to one bone and all of them
 * become a single skinned mesh, so a whole child costs one draw call.
 */
export class PuppetBuilder {
  private readonly root = new THREE.Bone();
  private readonly bones: THREE.Bone[] = [];
  private readonly parts: THREE.BufferGeometry[] = [];

  /** `paint` draws the part around the joint. */
  addBone(
    parent: THREE.Bone | null,
    x: number,
    y: number,
    z: number,
    paint: (batch: SceneryBatch) => void,
  ): THREE.Bone {
    const bone = new THREE.Bone();
    bone.position.set(x, y, z);
    (parent ?? this.root).add(bone);

    const batch = new SceneryBatch();
    paint(batch);
    const part = batch.build();
    bone.updateWorldMatrix(true, false);
    part.applyMatrix4(bone.matrixWorld);
    const { count } = part.getAttribute('position');
    const indices = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      indices[i * 4] = this.bones.length;
      weights[i * 4] = 1;
    }
    part.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    part.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    this.bones.push(bone);
    this.parts.push(part);
    return bone;
  }

  build(name: string): THREE.SkinnedMesh {
    const geometry = mergeGeometries(this.parts);
    for (const part of this.parts) {
      part.dispose();
    }
    const mesh = new THREE.SkinnedMesh(
      geometry,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // The bind pose says nothing about where the hands get
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 15, -3), 28);
    mesh.add(this.root);
    this.root.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4());
    return mesh;
  }
}

export function disposePuppet(mesh: THREE.SkinnedMesh): void {
  mesh.geometry.dispose();
  mesh.skeleton.dispose();
  for (const material of [mesh.material].flat()) {
    material.dispose();
  }
}
