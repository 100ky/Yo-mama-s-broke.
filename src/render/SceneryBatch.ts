import * as THREE from 'three';
import type { Vec3 } from '../sim/types';

type Range = readonly [min: number, max: number];
type Uv = readonly [u: number, v: number];

const NO_UVS: readonly Uv[] = [
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
];

/**
 * Collects coloured shapes into one geometry, so that a whole room of furniture
 * is drawn with a handful of draw calls.
 */
export class SceneryBatch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  /** Corners go counter-clockwise when looking at the visible side. */
  addQuad(
    corners: readonly [Vec3, Vec3, Vec3, Vec3],
    color: THREE.Color,
    uvs = NO_UVS,
  ): void {
    const [a, b, c] = corners;
    const abX = b.x - a.x;
    const abY = b.y - a.y;
    const abZ = b.z - a.z;
    const acX = c.x - a.x;
    const acY = c.y - a.y;
    const acZ = c.z - a.z;
    const nx = abY * acZ - abZ * acY;
    const ny = abZ * acX - abX * acZ;
    const nz = abX * acY - abY * acX;
    const size = Math.hypot(nx, ny, nz);

    const first = this.positions.length / 3;
    corners.forEach((corner, i) => {
      this.positions.push(corner.x, corner.y, corner.z);
      this.normals.push(nx / size, ny / size, nz / size);
      this.colors.push(color.r, color.g, color.b);
      this.uvs.push(...uvs[i]);
    });
    this.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** Raises a base, given counter-clockwise from above, into a solid block. */
  addPrism(
    base: readonly [Vec3, Vec3, Vec3, Vec3],
    height: number,
    color: THREE.Color,
  ): void {
    const top = base.map(({ x, y, z }) => ({ x, y: y + height, z }));
    this.addQuad([top[0], top[1], top[2], top[3]], color);
    for (let i = 0; i < 4; i += 1) {
      const next = (i + 1) % 4;
      this.addQuad([base[i], base[next], top[next], top[i]], color);
    }
  }

  addBox(
    [minX, maxX]: Range,
    [minY, maxY]: Range,
    [minZ, maxZ]: Range,
    color: THREE.Color,
  ): void {
    this.addPrism(
      [
        { x: minX, y: minY, z: maxZ },
        { x: maxX, y: minY, z: maxZ },
        { x: maxX, y: minY, z: minZ },
        { x: minX, y: minY, z: minZ },
      ],
      maxY - minY,
      color,
    );
  }

  /** Box standing on `y`, turned by `yaw` around its centre. */
  addTurnedBox(
    x: number,
    y: number,
    z: number,
    yaw: number,
    [sizeX, sizeY, sizeZ]: readonly [number, number, number],
    color: THREE.Color,
  ): void {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const corner = (dx: number, dz: number): Vec3 => ({
      x: x + dx * cos + dz * sin,
      y,
      z: z - dx * sin + dz * cos,
    });
    const halfX = sizeX / 2;
    const halfZ = sizeZ / 2;
    this.addPrism(
      [
        corner(-halfX, halfZ),
        corner(halfX, halfZ),
        corner(halfX, -halfZ),
        corner(-halfX, -halfZ),
      ],
      sizeY,
      color,
    );
  }

  /**
   * Copies any Three.js geometry into the batch and disposes the original.
   * Only batches with a texture need to keep the UVs.
   */
  addGeometry(
    geometry: THREE.BufferGeometry,
    color: THREE.Color,
    keepUvs = false,
  ): void {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const index = geometry.getIndex();
    const first = this.positions.length / 3;
    for (let i = 0; i < position.count; i += 1) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i));
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.colors.push(color.r, color.g, color.b);
      this.uvs.push(keepUvs ? uv.getX(i) : 0, keepUvs ? uv.getY(i) : 0);
    }
    const indexCount = index ? index.count : position.count;
    for (let i = 0; i < indexCount; i += 1) {
      this.indices.push(first + (index ? index.getX(i) : i));
    }
    geometry.dispose();
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(this.positions, 3),
    );
    geometry.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(this.normals, 3),
    );
    geometry.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(this.colors, 3),
    );
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    return geometry;
  }
}
