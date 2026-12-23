import * as THREE from 'three';
import { createPrng } from '../../sim/prng';
import { offsetFromCentre, type Track } from '../../sim/track';
import type { SceneryBatch } from '../SceneryBatch';
import { DECK_THICKNESS } from '../TrackBuilder';
import { FLOOR_Y, type Range } from './Room';

/** Top of a piece of furniture on which the track can stand. */
export interface Surface {
  x: Range;
  z: Range;
  y: number;
}

/** Distance between two supports along the track [m]. */
const DISTANCE = 12;
/** Anything lower stands on books, anything higher on towers of blocks. */
const MAX_BOOKS = 7;
const BLOCK = 3;
/** Books and planks are about this long in the direction of the track. */
const SUPPORT_DEPTH = 5.4;
/** Towers stand this far from the centreline. */
const TOWER_LATERAL = 3.6;

const PLANK = new THREE.Color(0xcfa56d);
const BLOCKS = [
  0xd9b27c, 0xb9412f, 0xd9a032, 0xe0bd8a, 0x3f7486, 0x5e8a4c, 0xcfa56d,
].map((hex) => new THREE.Color(hex));
const BOOKS = [
  0x7c2f28, 0x2f4a5c, 0xc79a45, 0x4d5b39, 0xd8c9a3, 0x8a5a3c, 0xb35f2a,
].map((hex) => new THREE.Color(hex));

/**
 * Whatever the children found to hold the track up in the air: books and blocks.
 * They stand on the floor or on the furniture under the track.
 */
export function addSupports(
  batch: SceneryBatch,
  track: Track,
  surfaces: readonly Surface[],
): void {
  const prng = createPrng(31);
  const pick = (colors: readonly THREE.Color[]) =>
    colors[Math.floor(prng.next() * colors.length)];
  const step = Math.round(DISTANCE / track.spacing);
  const count = track.samples.length;

  track.samples.forEach((sample, i) => {
    if (i % step !== 0 || !sample.hasRoad) return;
    let ground = FLOOR_Y;
    for (const { x, y, z } of surfaces) {
      const isOver =
        sample.x > x[0] &&
        sample.x < x[1] &&
        sample.z > z[0] &&
        sample.z < z[1];
      if (isOver) ground = Math.max(ground, y);
    }
    const yaw = Math.atan2(-sample.dirX, -sample.dirZ);
    // The road goes up and down above the flat top of the support
    const before = track.samples[(i + count - 1) % count];
    const after = track.samples[(i + 1) % count];
    const slope = Math.abs(after.y - before.y) / (2 * track.spacing);
    const height =
      sample.y - DECK_THICKNESS - ground - (slope * SUPPORT_DEPTH) / 2;
    if (height < 0.4) return;

    if (height < MAX_BOOKS) {
      const books = Math.max(1, Math.round(height / 1.2));
      const thickness = height / books;
      for (let level = 0; level < books; level += 1) {
        batch.addTurnedBox(
          sample.x,
          ground + level * thickness,
          sample.z,
          yaw + prng.range(-0.18, 0.18),
          [prng.range(8.5, 10.5), thickness * 0.97, prng.range(4.6, 5.4)],
          pick(BOOKS),
        );
      }
      return;
    }

    const plank = 0.7;
    const blocks = Math.round((height - plank) / BLOCK);
    const size = (height - plank) / blocks;
    for (const side of [-1, 1]) {
      const { x, z } = offsetFromCentre(sample, side * TOWER_LATERAL);
      for (let level = 0; level < blocks; level += 1) {
        batch.addTurnedBox(
          x,
          ground + level * size,
          z,
          yaw + prng.range(-0.12, 0.12),
          [BLOCK, size, BLOCK],
          pick(BLOCKS),
        );
      }
    }
    batch.addTurnedBox(
      sample.x,
      ground + height - plank,
      sample.z,
      yaw,
      [TOWER_LATERAL * 2 + BLOCK + 1, plank, BLOCK + 0.6],
      PLANK,
    );
  });
}
