import * as THREE from 'three';
import { SceneryBatch } from '../SceneryBatch';
import { ball } from '../toys/shapes';
import { place } from './furniture';

const FUR = new THREE.Color(0x9a948a);
const STRIPE = new THREE.Color(0x5f5a53);
const WHITE = new THREE.Color(0xf1eadb);
const PINK = new THREE.Color(0xd08f86);
const LINE = new THREE.Color(0x2f2a26);

/** Tabby curled up on its side. Not even four racing toys wake it up. */
export function addSleepingCat(
  room: SceneryBatch,
  x: number,
  y: number,
  z: number,
  yaw: number,
): void {
  const cat = new SceneryBatch();
  const add = (
    part: THREE.BufferGeometry,
    [atX, atY, atZ]: readonly [number, number, number],
    paint: THREE.Color,
  ) => cat.addGeometry(part.translate(atX, atY, atZ), paint);

  add(ball(7.6, 4.3, 5.4, 14), [0, 3.7, 0], FUR);
  add(ball(4.6, 3.6, 4.6, 12), [-4.8, 3.3, 1.2], FUR);
  add(ball(3.6, 2.6, 3, 10), [2.6, 2.2, 3.4], WHITE);
  for (const [atX, size] of [
    [-6.8, 0.62],
    [-4.4, 0.86],
    [-2, 0.98],
    [0.4, 1.01],
    [2.8, 0.95],
  ]) {
    add(
      new THREE.TorusGeometry(1, 0.07, 4, 12, Math.PI)
        .scale(5.45 * size, 4.4 * size, 7)
        .rotateY(Math.PI / 2 + atX * 0.05),
      [atX, 3.65, 0],
      STRIPE,
    );
  }

  // Head on the front paws
  const [headX, headY, headZ] = [7.2, 3.3, 3.4];
  add(ball(3.1, 2.7, 2.8, 12), [headX, headY, headZ], FUR);
  for (const side of [-1, 0, 1]) {
    add(
      new THREE.BoxGeometry(0.42, 0.2, 2.2).rotateX(-0.35),
      [headX + side * 0.9, headY + 2.45 - Math.abs(side) * 0.14, headZ + 0.9],
      STRIPE,
    );
  }
  add(ball(1.6, 1.05, 0.95, 9), [headX, 2.5, headZ + 2.4], WHITE);
  add(ball(0.45, 0.32, 0.3, 6), [headX, 3.2, headZ + 3.05], PINK);
  for (const side of [-1, 1]) {
    const lean = -side * 0.3;
    add(
      new THREE.ConeGeometry(1.15, 2.4, 4)
        .rotateY(Math.PI / 4)
        .scale(1, 1, 0.5)
        .rotateZ(lean),
      [headX + side * 1.9, 6.2, headZ - 0.3],
      FUR,
    );
    add(
      new THREE.ConeGeometry(0.7, 1.5, 4)
        .rotateY(Math.PI / 4)
        .scale(1, 1, 0.4)
        .rotateZ(lean),
      [headX + side * 1.85, 6, headZ + 0.15],
      PINK,
    );
    // Eyes shut tight
    add(
      new THREE.TorusGeometry(0.68, 0.12, 4, 8, Math.PI).rotateZ(Math.PI),
      [headX + side * 1.35, 3.9, headZ + 2.45],
      LINE,
    );
    for (const lift of [-0.16, 0.08]) {
      add(
        new THREE.BoxGeometry(2.4, 0.07, 0.07).rotateZ(side * lift),
        [headX + side * 2.5, 2.7 + lift * 2, headZ + 2.6],
        WHITE,
      );
    }
    add(ball(1.2, 0.9, 2.4, 8), [headX + side * 2, 0.9, 5], WHITE);
  }

  // Tail around the body
  add(
    new THREE.TorusGeometry(6.4, 1, 6, 14, 2.4)
      .rotateX(Math.PI / 2)
      .rotateY(-0.2)
      .scale(1.15, 1, 0.92),
    [-0.6, 1.1, 0.4],
    STRIPE,
  );
  place(room, cat, x, y, z, yaw);
}
