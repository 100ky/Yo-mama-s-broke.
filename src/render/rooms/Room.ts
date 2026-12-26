import * as THREE from 'three';
import type { CarSnapshot, Vec3 } from '../../sim/types';
import type { Lookout } from '../children/Children';
import { SCENERY_TILE, type SceneryBatch } from '../SceneryBatch';
import { disposeTexture } from '../textures';

/*
 * Rooms are built at the scale of a toy car, 1 unit = 3.125 cm (1:32). Furniture
 * is placed by hand around the track, so moving a track means moving it as well.
 */
export const FLOOR_Y = -0.09;
export const CEILING = 84;

export type Range = readonly [min: number, max: number];
type Point = readonly [x: number, z: number];

export type Box = readonly [x: Range, y: Range, z: Range, color: THREE.Color];

export const WHITE = new THREE.Color(0xffffff);

export function addBoxes(batch: SceneryBatch, boxes: readonly Box[]): void {
  for (const [x, y, z, color] of boxes) {
    batch.addBox(x, y, z, color);
  }
}

export function addFloor(
  batch: SceneryBatch,
  [minX, maxX]: Range,
  [minZ, maxZ]: Range,
  y: number,
  uv: (x: number, z: number) => readonly [number, number],
  color = WHITE,
): void {
  const corners: readonly [Vec3, Vec3, Vec3, Vec3] = [
    { x: minX, y, z: maxZ },
    { x: maxX, y, z: maxZ },
    { x: maxX, y, z: minZ },
    { x: minX, y, z: minZ },
  ];
  batch.addQuad(
    corners,
    color,
    corners.map(({ x, z }) => uv(x, z)),
  );
}

/** Ends are given left to right as seen from inside the room. */
export function addWall(
  batch: SceneryBatch,
  [fromX, fromZ]: Point,
  [toX, toZ]: Point,
  color: THREE.Color,
  bottom = FLOOR_Y,
  top = CEILING,
): void {
  const tile = 20;
  const length = Math.hypot(toX - fromX, toZ - fromZ) / tile;
  batch.addQuad(
    [
      { x: fromX, y: bottom, z: fromZ },
      { x: toX, y: bottom, z: toZ },
      { x: toX, y: top, z: toZ },
      { x: fromX, y: top, z: fromZ },
    ],
    color,
    [
      [0, bottom / tile],
      [length, bottom / tile],
      [length, top / tile],
      [0, top / tile],
    ],
  );
}

/** Surroundings of one track. */
export abstract class Room {
  /** Where children turn up to watch the race. */
  abstract readonly lookouts: readonly Lookout[];
  readonly root = new THREE.Group();
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  constructor() {
    this.root.name = 'room_root';
  }

  protected addMesh(
    name: string,
    batch: SceneryBatch,
    material: THREE.Material,
  ): THREE.Mesh {
    this.ownedMaterials.push(material);
    return this.addGeometry(name, batch.build(), material);
  }

  /**
   * Furniture in plain colours. What stands along the walls is far from the track
   * and does without a shadow, which would cost as much as the furniture itself.
   */
  protected addFurniture(near: SceneryBatch, alongWalls?: SceneryBatch): void {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.ownedMaterials.push(material);
    for (const tile of near.buildTiles(SCENERY_TILE)) {
      this.addGeometry('room_furniture', tile, material).castShadow = true;
    }
    for (const tile of alongWalls?.buildTiles(SCENERY_TILE * 2) ?? []) {
      this.addGeometry('room_background', tile, material).receiveShadow = false;
    }
  }

  private addGeometry(
    name: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
  ): THREE.Mesh {
    this.ownedGeometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.root.add(mesh);
    return mesh;
  }

  protected own<T extends THREE.Texture>(texture: T): T {
    this.ownedTextures.push(texture);
    return texture;
  }

  protected texturedMaterial(
    texture: THREE.Texture,
  ): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({ map: this.own(texture) });
  }

  /** For rooms where something happens when a car gets there. */
  followCars(_cars: readonly CarSnapshot[]): void {}

  /**
   * Moves what moves in the room. `haze` is the fog of the scene, for rooms where
   * it depends on the camera; `clearHaze` is what it looks like otherwise.
   */
  animate(
    _dt: number,
    _camera: THREE.Vector3,
    _haze: THREE.Fog,
    _clearHaze: THREE.Fog,
  ): void {}

  dispose(): void {
    for (const geometry of this.ownedGeometries) {
      geometry.dispose();
    }
    for (const material of this.ownedMaterials) {
      material.dispose();
    }
    for (const texture of this.ownedTextures) {
      disposeTexture(texture);
    }
  }
}
