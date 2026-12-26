import * as THREE from 'three';
import type { SceneryBatch } from '../SceneryBatch';
import { ball } from '../toys/shapes';

const color = (hex: number) => new THREE.Color(hex);
const PLATE = color(0xf2ebda);
const CAKE = color(0xa8642c);
const SUGAR = color(0xf6efe2);
const COCOA = color(0x6b3d22);
const RED = color(0xb9412f);
const TEAL = color(0x4b8a8a);
const MUSTARD = color(0xd9a032);
const BREAD = color(0xd8b27a);
const CRUST = color(0x8f5a2b);
const BUTTER = color(0xf3dd8c);
const CHIVES = color(0x5e8a4c);
const STEEL = color(0xcac8c0);
const LEMONADE = color(0xc43a4c);
const APPLE = color(0xb33a2a);
const APPLE_GREEN = color(0x9aae4c);
const STALK = color(0x4a3322);

type Outline = readonly (readonly [radius: number, y: number])[];

function turned(outline: Outline, segments = 18): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    outline.map(([radius, y]) => new THREE.Vector2(radius, y)),
    segments,
  );
}

/** Marble cake out of a fluted tin, with sugar on top. */
function createCake(): {
  crumb: THREE.BufferGeometry;
  sugar: THREE.BufferGeometry;
} {
  const flutes = 12;
  const ring = (outline: Outline) => {
    const geometry = turned(outline, flutes * 4);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const angle = Math.atan2(z, x);
      const wave = 1 + 0.045 * Math.abs(Math.cos((angle * flutes) / 2));
      position.setX(i, x * wave);
      position.setZ(i, z * wave);
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  return {
    // Its top is under the sugar, so it can be flat
    crumb: ring([
      [5.4, 0],
      [5.4, 2.4],
      [4.7, 3.8],
      [1.5, 3],
      [1.2, 0.6],
    ]),
    sugar: ring([
      [5.12, 3.2],
      [4.78, 3.95],
      [3.6, 4.72],
      [2.3, 4.4],
      [1.7, 3.5],
    ]),
  };
}

function addMug(
  batch: SceneryBatch,
  [x, y, z]: readonly [number, number, number],
  handleYaw: number,
  glaze: THREE.Color,
): void {
  const add = (part: THREE.BufferGeometry, paint: THREE.Color) =>
    batch.addGeometry(part.rotateY(handleYaw).translate(x, y, z), paint);
  add(
    turned([
      [0.1, 0.05],
      [1.8, 0.05],
      [2.1, 0.6],
      [2.15, 4],
      [1.95, 4],
      [1.9, 0.8],
    ]),
    glaze,
  );
  add(
    new THREE.CircleGeometry(1.94, 16)
      .rotateX(-Math.PI / 2)
      .translate(0, 3.3, 0),
    COCOA,
  );
  add(
    new THREE.TorusGeometry(1.15, 0.28, 5, 10, Math.PI)
      .rotateZ(-Math.PI / 2)
      .translate(2.05, 2.1, 0),
    glaze,
  );
}

/** Snack on the table, laid out so that nothing stands in the way of the race. */
export function addSnack(batch: SceneryBatch, tableY: number): void {
  const at = (
    part: THREE.BufferGeometry,
    [x, y, z]: readonly [number, number, number],
    paint: THREE.Color,
  ) => batch.addGeometry(part.translate(x, tableY + y, z), paint);

  // The cake in the bend, big as a roundabout
  const cake = createCake();
  at(
    turned(
      [
        [0.1, 0.05],
        [3, 0.05],
        [6.4, 0.7],
        [6.3, 0.9],
        [3, 0.35],
        [0.1, 0.35],
      ],
      24,
    ),
    [-24, 0, 7.4],
    PLATE,
  );
  at(cake.crumb, [-24, 0.5, 7.4], CAKE);
  at(cake.sugar, [-24, 0.52, 7.4], SUGAR);

  addMug(batch, [-41.5, tableY, 10], 0.7, TEAL);
  addMug(batch, [-9, tableY, 10.4], -0.5, RED);
  addMug(batch, [-38, tableY, -12], 2.6, MUSTARD);

  // Milk bottle
  at(
    turned(
      [
        [0.1, 0.05],
        [1.8, 0.05],
        [1.9, 5],
        [1.1, 7.2],
        [1.05, 9],
        [0.1, 9],
      ],
      14,
    ),
    [-30, 0, -16.6],
    SUGAR,
  );
  at(new THREE.CylinderGeometry(1.2, 1.2, 0.5, 12), [-30, 9.1, -16.6], STEEL);

  // Bread with butter and chives
  at(
    turned(
      [
        [0.1, 0.05],
        [2.4, 0.05],
        [4.4, 0.6],
        [4.3, 0.75],
        [2.4, 0.3],
        [0.1, 0.3],
      ],
      20,
    ),
    [3, 0, 10],
    PLATE,
  );
  for (const [x, z, yaw, lift] of [
    [1.6, 9.2, 0.4, 0.4],
    [4.2, 10.8, -0.5, 0.75],
  ]) {
    const slice = (width: number, height: number, up: number) =>
      new THREE.CylinderGeometry(1, 1, height, 14)
        .scale(width, 1, width * 0.62)
        .rotateY(yaw)
        .translate(0, lift + up, 0);
    at(slice(2.7, 0.6, 0.3), [x, 0, z], CRUST);
    at(slice(2.5, 0.62, 0.32), [x, 0, z], BREAD);
    at(slice(2.2, 0.1, 0.68), [x, 0, z], BUTTER);
    for (let i = 0; i < 7; i += 1) {
      const angle = i * 2.4;
      const reach = 0.3 + i * 0.19;
      at(
        new THREE.BoxGeometry(0.34, 0.12, 0.12)
          .rotateY(angle)
          .translate(
            Math.cos(angle) * reach,
            lift + 0.78,
            Math.sin(angle) * reach * 0.7,
          ),
        [x, 0, z],
        CHIVES,
      );
    }
  }

  // Glass of raspberry lemonade
  at(
    new THREE.CylinderGeometry(1.7, 1.35, 4.6, 14),
    [14.5, 2.35, 10],
    LEMONADE,
  );
  at(
    new THREE.CylinderGeometry(1.76, 1.72, 1, 14, 1, true),
    [14.5, 5.1, 10],
    PLATE,
  );
  at(
    new THREE.CylinderGeometry(0.16, 0.16, 7, 6).rotateZ(-0.3),
    [15, 4, 10],
    MUSTARD,
  );

  // Bowl of apples
  at(
    turned(
      [
        [0.1, 0.1],
        [2, 0.1],
        [4.4, 2.4],
        [4.6, 3.2],
        [4.3, 3.2],
        [1.8, 0.8],
        [0.1, 0.8],
      ],
      20,
    ),
    [14.5, 0, -13.6],
    TEAL,
  );
  for (const [x, y, z, paint] of [
    [12.8, 3.2, -14.6, APPLE],
    [16.2, 3.2, -14.4, APPLE_GREEN],
    [14.6, 3.2, -11.8, APPLE],
    [14.6, 5.2, -13.7, APPLE],
  ] as const) {
    at(ball(1.75, 1.6, 1.75, 12), [x, y, z], paint);
    at(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 5), [x, y + 1.8, z], STALK);
  }

  // Spoon next to the cake and sugar cubes that children are building with
  at(ball(1, 0.24, 1.5, 10), [-33.4, 0.35, 8.6], STEEL);
  batch.addTurnedBox(-33.4, tableY + 0.3, 12.2, 0, [0.4, 0.2, 5], STEEL);
  for (const [x, y, z] of [
    [-14.6, 0.05, 11.4],
    [-15.9, 0.05, 11.8],
    [-15.2, 1.2, 11.6],
    [-47, 0.05, 11],
    [-47.6, 0.05, -10.4],
  ]) {
    batch.addTurnedBox(x, tableY + y, z, x * 1.7, [1.1, 1.1, 1.1], SUGAR);
  }
}
