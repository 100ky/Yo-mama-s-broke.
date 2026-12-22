import * as THREE from 'three';
import { createPrng } from '../sim/prng';
import type { SceneryBatch } from './SceneryBatch';

type Triple = readonly [x: number, y: number, z: number];

const color = (hex: number) => new THREE.Color(hex);
const RED = color(0xb9412f);
const MUSTARD = color(0xd9a032);
const BLUE = color(0x3f7486);
const GREEN = color(0x5e8a4c);
const CREAM = color(0xe6d8b2);
const BLACK = color(0x2a2726);
const WOOD = color(0xd2a970);
const TEDDY = color(0xa97440);
const TEDDY_LIGHT = color(0xd8b27c);
const GLASS_TEAL = color(0x2b9a94);
const GLASS_ORANGE = color(0xe0762a);
const PLUM = color(0x7d3345);
const LEAF = color(0x4c7040);
const LEAF_LIGHT = color(0x92a05a);
const TOY_COLORS = [RED, MUSTARD, BLUE, GREEN, CREAM];

function ball(size: Triple): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, 14, 10).scale(...size);
}

function addTeddy(batch: SceneryBatch, x: number, z: number): void {
  const add = (at: Triple, size: Triple, fur: THREE.Color) =>
    batch.addGeometry(ball(size).translate(x + at[0], at[1], z + at[2]), fur);

  add([0, 3.4, 0], [3.1, 3.6, 2.8], TEDDY);
  add([0, 3.4, 1.2], [2.1, 2.5, 1.9], TEDDY_LIGHT);
  add([0, 8.4, 0.2], [2.6, 2.4, 2.3], TEDDY);
  add([0, 7.7, 2.1], [1.1, 0.9, 0.9], TEDDY_LIGHT);
  add([0, 8.1, 2.9], [0.4, 0.3, 0.3], BLACK);
  for (const side of [-1, 1]) {
    add([side * 2, 10.4, 0], [1, 1, 0.5], TEDDY);
    add([side * 0.9, 9, 2.2], [0.3, 0.3, 0.3], BLACK);
    add([side * 3, 4.6, 1], [1, 1, 2], TEDDY);
    add([side * 1.9, 1.2, 3.2], [1.3, 1.2, 2.4], TEDDY);
    add([side * 1.9, 1.2, 5.2], [1, 1, 0.5], TEDDY_LIGHT);
  }
}

/** Tin humming top lying on its side. */
function addHummingTop(batch: SceneryBatch, x: number, z: number): void {
  const bands: readonly [
    from: [number, number],
    to: [number, number],
    paint: THREE.Color,
  ][] = [
    [[0.05, 0], [1.6, 1.2], RED],
    [[1.6, 1.2], [3.3, 2.6], CREAM],
    [[3.3, 2.6], [3.3, 3.2], BLUE],
    [[3.3, 3.2], [2.4, 4.2], MUSTARD],
    [[2.4, 4.2], [1.4, 4.9], RED],
    [[1.4, 4.9], [0.25, 5.2], CREAM],
    [[0.25, 5.2], [0.25, 8], WOOD],
  ];
  const lean = (part: THREE.BufferGeometry) =>
    part.rotateZ(0.67).rotateY(0.8).translate(x, 0, z);
  for (const [from, to, paint] of bands) {
    const outline = [new THREE.Vector2(...from), new THREE.Vector2(...to)];
    batch.addGeometry(lean(new THREE.LatheGeometry(outline, 18)), paint);
  }
  batch.addGeometry(lean(ball([0.9, 0.6, 0.9]).translate(0, 8.2, 0)), WOOD);
}

/** Felt slippers left where somebody big has stepped out of them. */
function addSlipper(
  batch: SceneryBatch,
  x: number,
  z: number,
  yaw: number,
): void {
  const add = (part: THREE.BufferGeometry, felt: THREE.Color) =>
    batch.addGeometry(part.rotateY(yaw).translate(x, 0, z), felt);
  add(ball([1.75, 0.5, 4.4]).translate(0, 0.35, 0), BLACK);
  add(ball([1.5, 0.35, 3.9]).translate(0, 0.7, 0.2), CREAM);
  add(
    new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(1.8, 2.1, 2.7)
      .translate(0, 0.4, -1.7),
    PLUM,
  );
  add(ball([1.2, 1, 0.5]).translate(0, 1, 0.65), CREAM);
  add(ball([0.7, 0.7, 0.7]).translate(0, 2.5, -2.4), CREAM);
}

/** Blown glass fish, the pride of every television of its time. */
function addGlassFish(batch: SceneryBatch, [x, y, z]: Triple): void {
  const add = (part: THREE.BufferGeometry, glass: THREE.Color) =>
    batch.addGeometry(part.translate(x, y, z), glass);
  add(ball([1.2, 0.5, 2]).translate(0, 0.3, 0), GLASS_TEAL);
  add(ball([1, 1.6, 2.9]).rotateX(0.35).translate(0, 2.3, 0.2), GLASS_TEAL);
  add(ball([0.6, 0.7, 0.6]).translate(0, 1.3, 2.9), GLASS_ORANGE);
  for (const [height, lean] of [
    [3.4, -0.5],
    [2.8, -1.5],
  ]) {
    add(
      new THREE.ConeGeometry(1.1, height, 8)
        .scale(0.35, 1, 1)
        .rotateX(Math.PI)
        .translate(0, height / 2, 0)
        .rotateX(lean)
        .translate(0, 3, -2),
      GLASS_ORANGE,
    );
  }
  add(
    new THREE.ConeGeometry(1.3, 1.9, 8)
      .scale(0.3, 1, 1)
      .rotateX(-0.6)
      .translate(0, 4.2, -0.3),
    GLASS_ORANGE,
  );
  for (const side of [-1, 1]) {
    add(ball([0.2, 0.35, 0.35]).translate(side * 0.8, 2.2, 1.8), CREAM);
    add(ball([0.15, 0.2, 0.2]).translate(side * 0.95, 2.2, 1.9), BLACK);
  }
}

/** Mother-in-law's tongue in a ceramic pot. */
function addSnakePlant(batch: SceneryBatch, x: number, z: number): void {
  const prng = createPrng(4);
  batch.addGeometry(
    new THREE.CylinderGeometry(5, 3.8, 8, 14).translate(x, 4, z),
    GLASS_ORANGE,
  );
  batch.addGeometry(
    new THREE.CylinderGeometry(4.4, 4.4, 0.4, 14).translate(x, 8, z),
    BLACK,
  );
  for (let i = 0; i < 13; i += 1) {
    const height = prng.range(11, 22);
    const angle = prng.range(0, Math.PI * 2);
    const reach = prng.range(0.4, 3);
    batch.addGeometry(
      new THREE.ConeGeometry(prng.range(1.1, 1.6), height, 4)
        .scale(1, 1, 0.3)
        .translate(0, height / 2, 0)
        .rotateY(prng.range(0, Math.PI))
        .rotateZ(-reach * 0.06)
        .rotateY(angle)
        .translate(x + Math.cos(angle) * reach, 7, z - Math.sin(angle) * reach),
      i % 3 === 0 ? LEAF_LIGHT : LEAF,
    );
  }
}

/**
 * Small things around the flat: toys that nobody has tidied up, slippers, the
 * plant. Everything on the floor stays clear of LIVING_ROOM_TRACK.
 */
export function addToys(batch: SceneryBatch): void {
  const prng = createPrng(21);
  const cube = 2.6;
  const addCube = (x: number, y: number, z: number) => {
    batch.addTurnedBox(
      x,
      y,
      z,
      prng.range(-0.25, 0.25),
      [cube, cube, cube],
      TOY_COLORS[Math.floor(prng.next() * TOY_COLORS.length)],
    );
  };

  addTeddy(batch, -24, 24);
  addHummingTop(batch, -31, -2);
  addSlipper(batch, -88, -14, 0.5);
  addSlipper(batch, -83, -18, 0.15);
  addSnakePlant(batch, -92, -64);
  addGlassFish(batch, [-101, 24, 50]);

  // Rubber ball with a stripe
  batch.addGeometry(ball([3.5, 3.5, 3.5]).translate(14, 3.4, 27), RED);
  batch.addGeometry(
    new THREE.SphereGeometry(3.54, 20, 3, 0, Math.PI * 2, 1.32, 0.5)
      .rotateZ(0.35)
      .rotateX(0.5)
      .translate(14, 3.4, 27),
    CREAM,
  );

  // Pyramid of blocks and a few that rolled away
  for (let level = 0; level < 3; level += 1) {
    for (let i = 0; i < 3 - level; i += 1) {
      addCube(-52 + (i + level / 2) * (cube + 0.3), level * cube - 0.05, 25);
    }
  }
  for (const [x, z] of [
    [-40, 29],
    [-10, 32],
    [-21, 5],
    [31, 14],
    [-58, -20],
    [-64, -38],
    [52, 22],
  ]) {
    addCube(x, -0.05, z);
  }

  // Row of standing dominoes curving towards the ball
  for (let i = 0; i < 15; i += 1) {
    const angle = 0.3 + i * 0.13;
    batch.addTurnedBox(
      -6 + Math.cos(angle) * 13,
      -0.05,
      16 + Math.sin(angle) * 11,
      Math.PI / 2 - angle,
      [0.5, 3, 1.5],
      i % 2 === 0 ? BLACK : CREAM,
    );
  }

  for (const [x, z, yaw, shade] of [
    [-36, 20, 0.4, 0],
    [-34, 24, 1.3, 1],
    [-39, 23, 2.2, 2],
    [26, 30, 0.9, 3],
    [29, 27, 2.6, 0],
  ]) {
    const lieDown = (part: THREE.BufferGeometry) =>
      part
        .rotateZ(Math.PI / 2)
        .rotateY(yaw)
        .translate(x, 0.3, z);
    batch.addGeometry(
      lieDown(new THREE.CylinderGeometry(0.38, 0.38, 5, 8)),
      TOY_COLORS[shade],
    );
    batch.addGeometry(
      lieDown(new THREE.ConeGeometry(0.38, 1, 8).translate(0, 3, 0)),
      WOOD,
    );
  }
}
