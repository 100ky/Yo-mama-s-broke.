import * as THREE from 'three';
import type { Prng } from '../../sim/prng';
import { SceneryBatch } from '../SceneryBatch';
import type { Range } from './Room';

/*
 * Pieces of furniture that more rooms share. Every one is built around the origin:
 * it stands on y = 0 and faces +Z, its back is at z = 0 and its middle at x = 0.
 */

const color = (hex: number) => new THREE.Color(hex);
const BLACK = color(0x2a2726);
const CHROME = color(0xc4c2ba);
const RADIATOR_CORE = color(0xb5ab90);
const BOOK_COLORS = [
  0x7c2f28, 0x2f4a5c, 0xc79a45, 0x4d5b39, 0xd8c9a3, 0x8a5a3c, 0x3b3532,
].map(color);

/** Puts a piece of furniture into a room. */
export function place(
  room: SceneryBatch,
  piece: SceneryBatch,
  x: number,
  y: number,
  z: number,
  yaw = 0,
): void {
  room.addBatch(
    piece,
    new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z),
  );
}

export interface CabinetLook {
  body: THREE.Color;
  front: THREE.Color;
  /** Top board; without it there is none. */
  top?: THREE.Color;
  handle?: THREE.Color;
}

/** How one cabinet of a row opens; the number is its share of the width. */
type Cabinet = readonly [kind: 'door' | 'drawers' | 'both', share: number];

/** Row of cabinets with doors and drawers, on a plinth or on a wall. */
export function createCabinets(
  [width, height, depth]: readonly [number, number, number],
  cabinets: readonly Cabinet[],
  { body, front, top, handle = CHROME }: CabinetLook,
  plinth = 3,
): SceneryBatch {
  const batch = new SceneryBatch();
  const half = width / 2;
  const roof = top ? height - 1.4 : height;
  if (plinth > 0) {
    batch.addBox([-half, half], [0, plinth], [0, depth - 2], BLACK);
  }
  batch.addBox([-half, half], [plinth, roof], [0, depth], body);
  if (top) {
    batch.addBox(
      [-half - 0.3, half + 0.3],
      [roof, height],
      [0, depth + 0.8],
      top,
    );
  }

  const addFront = ([minX, maxX]: Range, [minY, maxY]: Range) => {
    batch.addBox([minX, maxX], [minY, maxY], [depth, depth + 0.5], front);
    const middle = (minX + maxX) / 2;
    batch.addBox(
      [middle - 1.6, middle + 1.6],
      [maxY - 1.6, maxY - 1],
      [depth + 0.5, depth + 1.1],
      handle,
    );
  };
  const shares = cabinets.reduce((sum, [, share]) => sum + share, 0);
  const from = plinth + 0.8;
  const to = roof - 0.6;
  let x = -half;
  for (const [kind, share] of cabinets) {
    const next = x + (width * share) / shares;
    const span = [x + 0.4, next - 0.4] as const;
    if (kind === 'drawers') {
      const drawer = (to - from) / 3;
      for (let i = 0; i < 3; i += 1) {
        addFront(span, [from + i * drawer, from + (i + 1) * drawer - 0.6]);
      }
    } else {
      const doorTop = kind === 'both' ? to - 6 : to;
      addFront(span, [from, doorTop]);
      if (kind === 'both') addFront(span, [doorTop + 0.6, to]);
    }
    x = next;
  }
  return batch;
}

/** Books standing on a shelf at `y`; now and then one of them is missing. */
export function addBooks(
  batch: SceneryBatch,
  prng: Prng,
  [from, to]: Range,
  y: number,
  [back, front]: Range,
  tallest = 11.5,
): void {
  let x = from + 0.3;
  while (x < to - 1.8) {
    const thickness = prng.range(0.7, 1.7);
    batch.addBox(
      [x, x + thickness],
      [y, y + tallest * prng.range(0.66, 1)],
      [back, front - prng.range(0.4, 1.6)],
      BOOK_COLORS[Math.floor(prng.next() * BOOK_COLORS.length)],
    );
    x += thickness + (prng.next() < 0.12 ? 2.5 : 0.08);
  }
}

/** Kitchen chair with a padded seat. */
export function createChair(
  wood: THREE.Color,
  seat: THREE.Color,
): SceneryBatch {
  const batch = new SceneryBatch();
  const half = 6.5;
  batch.addBox([-half, half], [11.6, 13], [0, 13.5], wood);
  batch.addBox([-half + 0.3, half - 0.3], [13, 14.4], [0.6, 13.2], seat);
  batch.addBox([-half, half], [20, 28], [0, 1.2], wood);
  for (const x of [-half, half - 1.2]) {
    batch.addBox([x, x + 1.2], [0, 28], [0, 1.2], wood);
    batch.addBox([x, x + 1.2], [0, 11.6], [12.2, 13.4], wood);
  }
  return batch;
}

/** Door with a glazed upper half. */
export function createDoor(
  paint: THREE.Color,
  glass: THREE.Color,
): SceneryBatch {
  const batch = new SceneryBatch();
  const half = 13;
  const height = 64;
  for (const x of [-half - 2, half - 0.4]) {
    batch.addBox([x, x + 2.4], [0, height + 2.4], [0, 1.6], paint);
  }
  batch.addBox([-half - 2, half + 2], [height, height + 2.4], [0, 1.6], paint);
  batch.addBox([-half, half], [0, height], [0, 0.7], paint);
  for (const [bottom, top, fill] of [
    [4, 26, paint],
    [31, 59, glass],
  ] as const) {
    batch.addBox([-9.6, 9.6], [bottom, top], [0.7, 1], fill);
  }
  batch.addBox([-half + 1, -half + 5], [29.4, 30.2], [1.6, 2.3], CHROME);
  batch.addBox([-half + 1, -half + 1.8], [27, 32], [0.7, 1.7], CHROME);
  return batch;
}

/** Ribbed radiator that hangs on a wall. */
export function createRadiator(
  width: number,
  paint: THREE.Color,
): SceneryBatch {
  const batch = new SceneryBatch();
  const half = width / 2;
  batch.addBox([-half, half], [0.6, 17.4], [1.2, 2.8], RADIATOR_CORE);
  for (let x = -half - 0.2; x < half; x += 2.1) {
    batch.addBox([x, x + 1.7], [0, 18], [1, 4], paint);
  }
  return batch;
}

/** Window with a view in two colours and curtains on its sides. */
export function createWindow(
  [width, height]: readonly [number, number],
  frame: THREE.Color,
  curtain: THREE.Color,
): SceneryBatch {
  const batch = new SceneryBatch();
  const half = width / 2;
  for (const x of [-half, -0.9, half - 1.8]) {
    batch.addBox([x, x + 1.8], [0, height], [0, 1.4], frame);
  }
  for (const y of [0, height * 0.72, height - 1.8]) {
    batch.addBox([-half, half], [y, y + 1.8], [0, 1.4], frame);
  }
  batch.addBox([-half - 1.5, half + 1.5], [-1.4, 0], [0, 4], frame);
  batch.addBox(
    [-half - 7, half + 7],
    [height + 2.4, height + 3.2],
    [2, 2.8],
    frame,
  );
  // Folds of the curtains
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const x = side * (half - 1 + i * 1.9);
      batch.addGeometry(
        new THREE.CylinderGeometry(1.1, 1.3, height + 5, 7, 1, true).translate(
          x,
          height / 2,
          2.4,
        ),
        curtain,
      );
    }
  }
  return batch;
}

/** The view belongs to a batch with an unlit material, so that it shines. */
export function createWindowView([width, height]: readonly [
  number,
  number,
]): SceneryBatch {
  const batch = new SceneryBatch();
  const half = width / 2;
  const addPane = (bottom: number, top: number, tint: THREE.Color) => {
    batch.addQuad(
      [
        { x: -half, y: bottom, z: 0.3 },
        { x: half, y: bottom, z: 0.3 },
        { x: half, y: top, z: 0.3 },
        { x: -half, y: top, z: 0.3 },
      ],
      tint,
    );
  };
  addPane(0, height * 0.3, color(0xb9cf9a));
  addPane(height * 0.3, height, color(0xd6ecf5));
  return batch;
}
