import * as THREE from 'three';
import { createPrng } from '../sim/prng';
import { offsetFromCentre, type Track, type TrackSample } from '../sim/track';
import type { Vec3 } from '../sim/types';
import { SceneryBatch } from './SceneryBatch';
import { createSlotTrackTexture } from './textures';

/**
 * The barrier is drawn this far behind the physical wall: the car collides as a
 * sphere that is narrower than its body, so the bodywork needs some room.
 */
const WALL_GAP = 0.35;
const BLOCK_DEPTH = 0.7;
const BLOCK_HEIGHT = 1;
/** Part of each block's length left free on both ends. */
const BLOCK_JOINT = 0.02;
/** Bends below this radius get red and cream blocks on the outside. */
const WARNING_BEND_RADIUS = 13;

const LINE_WIDTH = 0.25;
const KERB_WIDTH = 0.8;
const PAINT_Y = 0.015;
/** Samples per piece of the slot-car track; one piece is one texture tile. */
const PIECE_SAMPLES = 4;
const ROAD_STRIPS = 4;

const GATE_HEIGHT = 7.5;
const GATE_BLOCK = 1.5;

const NO_TINT = new THREE.Color(0xffffff);
const CREAM = new THREE.Color(0xf1e6c8);
const RED = new THREE.Color(0xc23a2c);
const BLACK = new THREE.Color(0x2a2624);
const RULER = new THREE.Color(0xe3b04b);
const BARE_WOOD = [0xd9b27c, 0xcfa56d, 0xe0bd8a].map((c) => new THREE.Color(c));
const PAINTED_WOOD = [0xb9412f, 0xd9a032, 0x3f7486, 0x5e8a4c].map(
  (c) => new THREE.Color(c),
);

/** Point in the frame of a sample: metres to the right, up and forwards. */
function place(
  sample: TrackSample,
  right: number,
  y: number,
  forward = 0,
): Vec3 {
  const { x, z } = offsetFromCentre(sample, right);
  return { x: x + sample.dirX * forward, y, z: z + sample.dirZ * forward };
}

/** Everything that follows the centreline: road, kerbs, barriers, start gate. */
export class TrackBuilder {
  readonly root = new THREE.Group();
  private readonly track: Track;
  private readonly prng = createPrng(5);
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  constructor(track: Track) {
    this.root.name = 'track_root';
    this.track = track;

    const roadTexture = createSlotTrackTexture();
    this.ownedTextures.push(roadTexture);
    const roadMat = new THREE.MeshLambertMaterial({ map: roadTexture });
    const paintMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.ownedMaterials.push(roadMat, paintMat);

    const road = new SceneryBatch();
    this.addRoad(road);
    this.addMesh('track_road', road, roadMat);

    const paint = new SceneryBatch();
    this.addKerbs(paint);
    this.addStartLine(paint);
    this.addMesh('track_paint', paint, paintMat);

    const blocks = new SceneryBatch();
    this.addBarriers(blocks);
    this.addStartGate(blocks);
    this.addMesh('track_blocks', blocks, paintMat).castShadow = true;
  }

  private addMesh(
    name: string,
    batch: SceneryBatch,
    material: THREE.Material,
  ): THREE.Mesh {
    const geometry = batch.build();
    this.ownedGeometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.root.add(mesh);
    return mesh;
  }

  private pick(colors: readonly THREE.Color[]): THREE.Color {
    return colors[Math.floor(this.prng.next() * colors.length)];
  }

  private forEachSegment(
    visit: (from: TrackSample, to: TrackSample, index: number) => void,
  ): void {
    const { samples } = this.track;
    for (let i = 0; i < samples.length; i += 1) {
      visit(samples[i], samples[(i + 1) % samples.length], i);
    }
  }

  private addRoad(batch: SceneryBatch): void {
    const edge = this.track.roadHalfWidth + WALL_GAP;
    this.forEachSegment((from, to, i) => {
      const v0 = (i % PIECE_SAMPLES) / PIECE_SAMPLES;
      const v1 = v0 + 1 / PIECE_SAMPLES;
      for (let strip = 0; strip < ROAD_STRIPS; strip += 1) {
        const u0 = strip / ROAD_STRIPS;
        const u1 = (strip + 1) / ROAD_STRIPS;
        const left = (u0 * 2 - 1) * edge;
        const right = (u1 * 2 - 1) * edge;
        batch.addQuad(
          [
            place(from, left, 0),
            place(from, right, 0),
            place(to, right, 0),
            place(to, left, 0),
          ],
          NO_TINT,
          [
            [u0, v0],
            [u1, v0],
            [u1, v1],
            [u0, v1],
          ],
        );
      }
    });
  }

  private addKerbs(batch: SceneryBatch): void {
    const edge = this.track.roadHalfWidth + WALL_GAP;
    this.forEachSegment((from, to, i) => {
      const isBend = from.curvature !== 0;
      const inner = edge - (isBend ? KERB_WIDTH : LINE_WIDTH);
      const color = isBend && i % 2 === 0 ? RED : CREAM;
      for (const [left, right] of [
        [-edge, -inner],
        [inner, edge],
      ]) {
        batch.addQuad(
          [
            place(from, left, PAINT_Y),
            place(from, right, PAINT_Y),
            place(to, right, PAINT_Y),
            place(to, left, PAINT_Y),
          ],
          color,
        );
      }
    });
  }

  private addStartLine(batch: SceneryBatch): void {
    const line = this.track.samples[0];
    const columns = 12;
    const square = ((this.track.roadHalfWidth - LINE_WIDTH) * 2) / columns;
    for (let column = 0; column < columns; column += 1) {
      for (let row = 0; row < 2; row += 1) {
        const left = (column - columns / 2) * square;
        const back = (row - 1) * square;
        batch.addQuad(
          [
            place(line, left, PAINT_Y, back),
            place(line, left + square, PAINT_Y, back),
            place(line, left + square, PAINT_Y, back + square),
            place(line, left, PAINT_Y, back + square),
          ],
          (column + row) % 2 === 0 ? CREAM : BLACK,
        );
      }
    }
  }

  /** Both edges of the road are lined with wooden toy blocks. */
  private addBarriers(batch: SceneryBatch): void {
    const near = this.track.roadHalfWidth + WALL_GAP;
    const far = near + BLOCK_DEPTH;
    this.forEachSegment((from, to, i) => {
      for (const side of [-1, 1]) {
        const isWarning = from.curvature * side < -1 / WARNING_BEND_RADIUS;
        const warning = i % 2 === 0 ? RED : CREAM;
        const wood = this.pick(
          this.prng.next() < 0.35 ? PAINTED_WOOD : BARE_WOOD,
        );
        const left = Math.min(side * near, side * far);
        const right = Math.max(side * near, side * far);
        const between = (lateral: number, t: number): Vec3 => {
          const a = place(from, lateral, 0);
          const b = place(to, lateral, 0);
          return { x: a.x + (b.x - a.x) * t, y: 0, z: a.z + (b.z - a.z) * t };
        };
        batch.addPrism(
          [
            between(left, BLOCK_JOINT),
            between(right, BLOCK_JOINT),
            between(right, 1 - BLOCK_JOINT),
            between(left, 1 - BLOCK_JOINT),
          ],
          BLOCK_HEIGHT * this.prng.range(0.88, 1.08),
          isWarning ? warning : wood,
        );
      }
    });
  }

  /** Two towers of blocks with a school ruler laid across. */
  private addStartGate(batch: SceneryBatch): void {
    const line = this.track.samples[0];
    const yaw = Math.atan2(-line.dirX, -line.dirZ);
    const reach = this.track.roadHalfWidth + WALL_GAP + BLOCK_DEPTH + 1;

    for (const side of [-1, 1]) {
      const { x, z } = place(line, side * reach, 0);
      for (let y = 0; y < GATE_HEIGHT; y += GATE_BLOCK) {
        batch.addTurnedBox(
          x,
          y,
          z,
          yaw + this.prng.range(-0.2, 0.2),
          [GATE_BLOCK, GATE_BLOCK, GATE_BLOCK],
          this.pick(PAINTED_WOOD),
        );
      }
    }

    const half = reach + 1.4;
    batch.addTurnedBox(
      line.x,
      GATE_HEIGHT,
      line.z,
      yaw,
      [half * 2, 1.3, 0.16],
      RULER,
    );
    // One mark per centimetre at the 1:32 scale of the room
    const centimetre = 0.3125;
    const marks = Math.floor((half - 0.2) / centimetre);
    for (let i = -marks; i <= marks; i += 1) {
      const left = i * centimetre - 0.03;
      const right = left + 0.06;
      const top =
        GATE_HEIGHT + (i % 10 === 0 ? 0.75 : i % 5 === 0 ? 0.55 : 0.35);
      batch.addQuad(
        [
          place(line, left, GATE_HEIGHT, -0.1),
          place(line, right, GATE_HEIGHT, -0.1),
          place(line, right, top, -0.1),
          place(line, left, top, -0.1),
        ],
        BLACK,
      );
    }
  }

  dispose(): void {
    for (const geometry of this.ownedGeometries) {
      geometry.dispose();
    }
    for (const material of this.ownedMaterials) {
      material.dispose();
    }
    for (const texture of this.ownedTextures) {
      texture.dispose();
    }
  }
}
