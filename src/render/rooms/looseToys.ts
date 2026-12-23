import * as THREE from 'three';
import type { SceneryBatch } from '../SceneryBatch';
import { ball } from '../toys/shapes';

/* Toys that nobody has tidied up. They lie on the floor in more than one room. */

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
const DAPPLE = color(0xe9e0cc);
export const TOY_COLORS = [RED, MUSTARD, BLUE, GREEN, CREAM];

export function addTeddy(batch: SceneryBatch, x: number, z: number): void {
  const add = (at: Triple, size: Triple, fur: THREE.Color) =>
    batch.addGeometry(
      ball(...size, size[0] > 2 ? 14 : 8).translate(
        x + at[0],
        at[1],
        z + at[2],
      ),
      fur,
    );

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
export function addHummingTop(batch: SceneryBatch, x: number, z: number): void {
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
  batch.addGeometry(lean(ball(0.9, 0.6, 0.9, 14).translate(0, 8.2, 0)), WOOD);
}

/** Rubber ball with a stripe. */
export function addRubberBall(
  batch: SceneryBatch,
  x: number,
  z: number,
  rubber: THREE.Color,
): void {
  batch.addGeometry(ball(3.5, 3.5, 3.5, 14).translate(x, 3.4, z), rubber);
  batch.addGeometry(
    new THREE.SphereGeometry(3.54, 20, 3, 0, Math.PI * 2, 1.32, 0.5)
      .rotateZ(0.35)
      .rotateX(0.5)
      .translate(x, 3.4, z),
    CREAM,
  );
}

export function addCrayon(
  batch: SceneryBatch,
  x: number,
  z: number,
  yaw: number,
  wax: THREE.Color,
): void {
  const lieDown = (part: THREE.BufferGeometry) =>
    part
      .rotateZ(Math.PI / 2)
      .rotateY(yaw)
      .translate(x, 0.3, z);
  batch.addGeometry(lieDown(new THREE.CylinderGeometry(0.38, 0.38, 5, 8)), wax);
  batch.addGeometry(
    lieDown(new THREE.ConeGeometry(0.38, 1, 8).translate(0, 3, 0)),
    WOOD,
  );
}

/** Wooden horse on rockers; it looks to -Z before it is turned. */
export function addRockingHorse(
  batch: SceneryBatch,
  x: number,
  z: number,
  yaw: number,
): void {
  const add = (part: THREE.BufferGeometry, paint: THREE.Color) =>
    batch.addGeometry(part.rotateY(yaw).translate(x, 0, z), paint);

  for (const side of [-1, 1]) {
    // Part of a big ring that touches the floor
    add(
      new THREE.TorusGeometry(17, 0.7, 5, 14, 1.35)
        .rotateZ(-Math.PI / 2 - 0.675)
        .rotateY(Math.PI / 2)
        .translate(side * 3.4, 17.6, 0),
      RED,
    );
    for (const end of [-1, 1]) {
      add(
        new THREE.CylinderGeometry(0.95, 0.7, 11, 7)
          .rotateX(-end * 0.3)
          .rotateZ(side * 0.08)
          .translate(side * 2.8, 7, end * 6.6),
        DAPPLE,
      );
    }
    add(ball(0.35, 0.5, 0.5, 7).translate(side * 1.5, 24.4, -11.4), BLACK);
    add(
      new THREE.ConeGeometry(0.6, 1.8, 5).translate(side * 0.9, 27, -9.6),
      DAPPLE,
    );
  }
  add(ball(3.3, 3.4, 7.4, 12).translate(0, 14, 0), DAPPLE);
  add(
    new THREE.CapsuleGeometry(2, 7, 3, 9)
      .rotateX(-0.6)
      .translate(0, 19.4, -7.2),
    DAPPLE,
  );
  add(ball(1.7, 1.8, 3.2, 10).rotateX(-0.4).translate(0, 23.6, -11.8), DAPPLE);
  // Mane, tail, saddle and the bar to hold on to
  for (let i = 0; i < 6; i += 1) {
    add(
      ball(0.7, 1.4, 1.2, 7).translate(0, 26.4 - i * 1.9, -9 + i * 1.15),
      MUSTARD,
    );
  }
  add(ball(0.9, 4, 1.1, 8).rotateX(-0.35).translate(0, 13.4, 8.2), MUSTARD);
  add(ball(3.5, 1.4, 3.4, 10).translate(0, 16.8, 0.6), RED);
  add(
    new THREE.CylinderGeometry(0.4, 0.4, 7.4, 6)
      .rotateZ(Math.PI / 2)
      .translate(0, 22, -7.4),
    BLUE,
  );
}

/** Globe on a stand, with a few continents that nobody would recognise. */
export function addGlobe(batch: SceneryBatch, [x, y, z]: Triple): void {
  const add = (part: THREE.BufferGeometry, paint: THREE.Color) =>
    batch.addGeometry(part.translate(x, y, z), paint);
  add(
    new THREE.CylinderGeometry(1.4, 2.2, 0.9, 12).translate(0, 0.45, 0),
    WOOD,
  );
  add(new THREE.CylinderGeometry(0.4, 0.4, 2, 6).translate(0, 1.6, 0), WOOD);
  add(
    new THREE.TorusGeometry(3.7, 0.22, 4, 14, Math.PI)
      .rotateZ(-Math.PI / 2 - 0.4)
      .translate(0, 5.8, 0),
    MUSTARD,
  );
  add(ball(3.3, 3.3, 3.3, 14).translate(0, 5.8, 0), BLUE);
  for (const [lift, turn, wide, tall] of [
    [0.4, 0.4, 1.5, 1.2],
    [-0.4, 1, 1, 1.4],
    [0.5, 2.4, 1.9, 1],
    [-0.2, 3.6, 1.2, 1.3],
    [0.3, 5, 1.6, 1.3],
  ]) {
    add(
      ball(wide, tall, 0.5, 8)
        .translate(0, 0, 3)
        .rotateX(-lift)
        .rotateY(turn)
        .translate(0, 5.8, 0),
      GREEN,
    );
  }
}
