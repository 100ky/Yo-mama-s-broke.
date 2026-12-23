import * as THREE from 'three';
import { createPrng } from '../../sim/prng';
import type { Track } from '../../sim/track';
import type { Vec3 } from '../../sim/types';
import type { Lookout } from '../children/Children';
import { SceneryBatch } from '../SceneryBatch';
import { createGinghamTexture, createLinoTexture } from '../textures';
import { addSleepingCat } from './cat';
import {
  addBooks,
  createCabinets,
  createChair,
  createDoor,
  createRadiator,
  createWindow,
  createWindowView,
  place,
} from './furniture';
import {
  addBoxes,
  addFloor,
  addWall,
  CEILING,
  FLOOR_Y,
  Room,
  WHITE,
} from './Room';
import { addSnack } from './snack';
import { addSupports, type Surface } from './supports';

const WEST = -82;
const EAST = 118;
const NORTH = -64;
const SOUTH = 62;
/** Painted with washable oil paint up to here. */
const OIL_PAINT_TOP = 46;

const COUNTER: Surface = { x: [WEST, -57], z: [-32, 60], y: 24 };
const TABLE: Surface = { x: [-50, 24], z: [-20, 14], y: 24 };
const BENCH: Surface = { x: [40, 58.5], z: [-36, 13], y: 14.4 };
/** How far the tablecloth hangs down. */
const CLOTH_DROP = 5.5;

const color = (hex: number) => new THREE.Color(hex);
const CREAM = color(0xece2c6);
const BLACK = color(0x2a2726);
const CHROME = color(0xc4c2ba);
const OAK = color(0xa8733f);
const VENEER = color(0x885839);
const VENEER_LIGHT = color(0xa56e48);
const VENEER_DARK = color(0x4d2f1e);
const FRONT = color(0x9dbdb6);
const WORKTOP = color(0x9a7a58);
const WALL = color(0xe3dcbf);
const OIL_PAINT = color(0xb4c199);
const PAINTED_LINE = color(0x7d8f5f);
const SKIRTING = color(0x5f3d26);
const VINYL = color(0xb35f2a);
const TILE = color(0xe9e4d2);
const TILE_PRINT = color(0xd39a4a);
const CURTAIN = color(0xd9853b);
const PLATE = color(0xf2ebda);

const LOOKOUTS: readonly Lookout[] = [
  // Behind the table, holding its edge
  {
    x: -2,
    z: -25,
    faces: [-8, 0],
    posture: 'standing',
    cover: 13,
    hands: 'edge',
    edge: [24, 5],
    from: 140,
    to: 216,
  },
  // Right next to the jump
  {
    x: 32,
    z: -17,
    faces: [22, 0],
    posture: 'standing',
    cover: 15,
    hands: 'wave',
    from: 172,
    to: 262,
  },
  // On the floor under the table
  {
    x: 9,
    z: 1,
    faces: [36, 29],
    posture: 'lying',
    hands: 'chin',
    from: 264,
    to: 28,
  },
  // At the top of the ramp
  {
    x: -50,
    z: 49,
    faces: [-30, 34],
    posture: 'standing',
    hands: 'wave',
    from: 300,
    to: 125,
  },
];

/** Grandma's kitchen around SNACK_TRACK. */
export class Kitchen extends Room {
  readonly lookouts = LOOKOUTS;
  private readonly prng = createPrng(14);

  constructor(track: Track) {
    super();
    const lino = new SceneryBatch();
    addFloor(lino, [WEST, EAST], [NORTH, SOUTH], FLOOR_Y, (x, z) => [
      x / 12.8,
      z / 12.8,
    ]);
    this.addMesh('room_lino', lino, this.texturedMaterial(createLinoTexture()));
    this.addWalls();
    this.addTablecloth();

    const furniture = new SceneryBatch();
    this.addTable(furniture);
    this.addBench(furniture);
    addSnack(furniture, TABLE.y);
    addSleepingCat(furniture, 49.5, BENCH.y, -17, -1.5);
    addSupports(furniture, track, [COUNTER, TABLE, BENCH]);

    const background = new SceneryBatch();
    this.addWestSide(background);
    this.addNorthSide(background);
    this.addDresser(background);
    this.addPantry(background);
    place(
      background,
      createDoor(CREAM, WORKTOP),
      EAST,
      FLOOR_Y,
      -38,
      -Math.PI / 2,
    );
    place(background, createRadiator(30, CREAM), 84, 4, SOUTH, Math.PI);
    this.addFurniture(furniture, background);
  }

  private addWalls(): void {
    const walls = new SceneryBatch();
    const corners = [
      [WEST, SOUTH],
      [WEST, NORTH],
      [EAST, NORTH],
      [EAST, SOUTH],
    ] as const;
    corners.forEach((from, i) => {
      const to = corners[(i + 1) % corners.length];
      addWall(walls, from, to, OIL_PAINT, FLOOR_Y, OIL_PAINT_TOP);
      addWall(
        walls,
        from,
        to,
        PAINTED_LINE,
        OIL_PAINT_TOP,
        OIL_PAINT_TOP + 0.8,
      );
      addWall(walls, from, to, WALL, OIL_PAINT_TOP + 0.8, CEILING);
    });
    addBoxes(walls, [
      [[EAST - 0.6, EAST], [FLOOR_Y, 2.6], [NORTH, SOUTH], SKIRTING],
      [[WEST, EAST], [FLOOR_Y, 2.6], [SOUTH - 0.6, SOUTH], SKIRTING],
    ]);
    this.addMesh(
      'room_walls',
      walls,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );

    const view = new SceneryBatch();
    place(view, createWindowView([44, 34]), WEST, 37, 20, Math.PI / 2);
    this.addMesh(
      'room_window_view',
      view,
      new THREE.MeshBasicMaterial({ vertexColors: true }),
    );
  }

  /** Checked cloth that hangs over all edges of the table. */
  private addTablecloth(): void {
    const cloth = new SceneryBatch();
    const [minX, maxX] = [TABLE.x[0] - 0.3, TABLE.x[1] + 0.3];
    const [minZ, maxZ] = [TABLE.z[0] - 0.3, TABLE.z[1] + 0.3];
    const y = TABLE.y + 0.03;
    const check = 3.2;
    addFloor(cloth, [minX, maxX], [minZ, maxZ], y, (x, z) => [
      x / check,
      z / check,
    ]);
    const corners = [
      [minX, maxZ],
      [maxX, maxZ],
      [maxX, minZ],
      [minX, minZ],
    ] as const;
    corners.forEach(([fromX, fromZ], i) => {
      const [toX, toZ] = corners[(i + 1) % corners.length];
      const along = (x: number, z: number) => (i % 2 === 0 ? x : z) / check;
      cloth.addQuad(
        [
          { x: fromX, y: y - CLOTH_DROP, z: fromZ },
          { x: toX, y: y - CLOTH_DROP, z: toZ },
          { x: toX, y, z: toZ },
          { x: fromX, y, z: fromZ },
        ],
        WHITE,
        [
          [along(fromX, fromZ), 0],
          [along(toX, toZ), 0],
          [along(toX, toZ), CLOTH_DROP / check],
          [along(fromX, fromZ), CLOTH_DROP / check],
        ],
      );
    });
    this.addMesh(
      'room_tablecloth',
      cloth,
      this.texturedMaterial(createGinghamTexture('#c23a2c')),
    ).castShadow = true;
  }

  private addTable(batch: SceneryBatch): void {
    const [minX, maxX] = TABLE.x;
    const [minZ, maxZ] = TABLE.z;
    const { y } = TABLE;
    batch.addBox([minX, maxX], [y - 1.4, y], [minZ, maxZ], OAK);
    for (const x of [minX + 1.5, maxX - 3.7]) {
      for (const z of [minZ + 1.5, maxZ - 3.7]) {
        batch.addBox([x, x + 2.2], [FLOOR_Y, y - 1.4], [z, z + 2.2], OAK);
      }
    }
    place(batch, createChair(OAK, VINYL), -34, FLOOR_Y, -31, 0.12);
  }

  private addBench(batch: SceneryBatch): void {
    const [minX, maxX] = BENCH.x;
    const [minZ, maxZ] = BENCH.z;
    addBoxes(batch, [
      [[minX, maxX], [12.6, BENCH.y], [minZ, maxZ], VINYL],
      [[minX + 0.5, maxX - 0.5], [10.8, 12.6], [minZ + 0.5, maxZ - 0.5], OAK],
    ]);
    for (const x of [minX + 0.8, maxX - 2.6]) {
      for (const z of [minZ + 0.8, maxZ - 2.6]) {
        batch.addBox([x, x + 1.8], [FLOOR_Y, 10.8], [z, z + 1.8], OAK);
      }
    }
  }

  /** The counter on which the track turns around, under the window. */
  private addWestSide(batch: SceneryBatch): void {
    const [minZ, maxZ] = COUNTER.z;
    const middle = (minZ + maxZ) / 2;
    const look = { body: CREAM, front: FRONT, top: WORKTOP };
    const depth = COUNTER.x[1] - WEST - 0.8;
    place(
      batch,
      createCabinets(
        [maxZ - minZ, COUNTER.y - FLOOR_Y, depth],
        [
          ['both', 1],
          ['both', 1],
          ['drawers', 1.2],
          ['both', 1],
          ['both', 1],
        ],
        look,
      ),
      WEST,
      FLOOR_Y,
      middle,
      Math.PI / 2,
    );
    this.addTiles(batch, [minZ, maxZ], (along, y, out) => ({
      x: WEST + out,
      y,
      z: -along,
    }));
    place(
      batch,
      createWindow([44, 34], CREAM, CURTAIN),
      WEST,
      37,
      20,
      Math.PI / 2,
    );

    // Bread bin and jars for flour, sugar and salt
    batch.addBox([-79, -66], [24, 29.5], [42, 58], VENEER_LIGHT);
    batch.addGeometry(
      new THREE.CylinderGeometry(4, 4, 15.6, 12, 1, false, 0, Math.PI)
        .rotateX(Math.PI / 2)
        .translate(-70.2, 29.4, 50),
      VENEER,
    );
    [5, 4.2, 3.4].forEach((height, i) => {
      const z = -10 - i * 6;
      const radius = 2.7 - i * 0.3;
      batch.addGeometry(
        new THREE.CylinderGeometry(radius, radius, height, 14).translate(
          -77,
          24 + height / 2,
          z,
        ),
        PLATE,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(
          radius + 0.05,
          radius + 0.05,
          1,
          14,
        ).translate(-77, 24 + height * 0.55, z),
        FRONT,
      );
      batch.addGeometry(
        new THREE.CylinderGeometry(radius * 0.7, radius, 0.9, 14).translate(
          -77,
          24.4 + height,
          z,
        ),
        OAK,
      );
    });
  }

  /** Two rows of tiles above a worktop; every other one has a flower. */
  private addTiles(
    batch: SceneryBatch,
    [from, to]: readonly [number, number],
    at: (along: number, y: number, out: number) => Vec3,
  ): void {
    const size = 4.8;
    const count = Math.floor((to - from) / size);
    const addSquare = (
      x: number,
      y: number,
      half: number,
      out: number,
      tint: THREE.Color,
    ) =>
      batch.addQuad(
        [
          at(x - half, y - half, out),
          at(x + half, y - half, out),
          at(x + half, y + half, out),
          at(x - half, y + half, out),
        ],
        tint,
      );
    for (let column = 0; column < count; column += 1) {
      for (let row = 0; row < 2; row += 1) {
        const x = -to + (column + 0.5) * size;
        const y = 24 + (row + 0.5) * size;
        const hasPrint = (column + row) % 2 === 0;
        addSquare(x, y, size / 2 - 0.1, 0.1, hasPrint ? TILE_PRINT : TILE);
        if (hasPrint) addSquare(x, y, size / 2 - 0.9, 0.25, TILE);
      }
    }
  }

  /** Cooker, sink and fridge along the wall behind the table. */
  private addNorthSide(batch: SceneryBatch): void {
    const look = { body: CREAM, front: FRONT, top: WORKTOP };
    const height = 26 - FLOOR_Y;
    const depth = 17;
    place(
      batch,
      createCabinets(
        [34, height, depth],
        [
          ['both', 1],
          ['drawers', 1],
        ],
        look,
      ),
      -39,
      FLOOR_Y,
      NORTH,
    );
    place(
      batch,
      createCabinets(
        [42, height, depth],
        [
          ['both', 1],
          ['door', 1.2],
          ['both', 1],
        ],
        look,
      ),
      23.6,
      FLOOR_Y,
      NORTH,
    );
    this.addCooker(batch);

    // Fridge with round corners is a dream for later
    addBoxes(batch, [
      [[56, 76], [1, 47], [NORTH, NORTH + 18], CREAM],
      [[56.3, 75.7], [2, 33], [NORTH + 18, NORTH + 18.7], PLATE],
      [[56.3, 75.7], [34, 46.4], [NORTH + 18, NORTH + 18.7], PLATE],
      [[57.6, 58.6], [22, 31], [NORTH + 18.7, NORTH + 19.6], CHROME],
      [[57.6, 58.6], [36, 42], [NORTH + 18.7, NORTH + 19.6], CHROME],
      [[57, 75], [FLOOR_Y, 1], [NORTH, NORTH + 17], BLACK],
    ]);

    const cupboard = createCabinets(
      [34, 20, 11],
      [
        ['door', 1],
        ['door', 1],
        ['door', 1],
      ],
      { body: CREAM, front: FRONT },
      0,
    );
    place(batch, cupboard, -39, 48, NORTH);
    place(batch, cupboard, 27, 48, NORTH);
    this.addClock(batch, 4, 60, NORTH);

    // Shelf with pots over the sink
    batch.addBox([-20, 1], [38, 39], [NORTH, NORTH + 8], OAK);
    for (const [x, radius, paint] of [
      [-16, 3.2, VINYL],
      [-9.4, 2.6, FRONT],
      [-4, 2, CREAM],
    ] as const) {
      batch.addGeometry(
        new THREE.CylinderGeometry(
          radius,
          radius * 0.94,
          radius * 1.5,
          14,
        ).translate(x, 39 + radius * 0.75, NORTH + 4),
        paint,
      );
      batch.addBox(
        [x + radius, x + radius + 3],
        [39 + radius * 1.1, 39.5 + radius * 1.1],
        [NORTH + 3.7, NORTH + 4.3],
        BLACK,
      );
    }
  }

  private addCooker(batch: SceneryBatch): void {
    const front = NORTH + 18;
    addBoxes(batch, [
      [[-21.6, 2.2], [FLOOR_Y, 26], [NORTH, front], CREAM],
      [[-21, 1.6], [26, 26.4], [NORTH + 1, front - 1], BLACK],
      [[-20, 0.6], [5, 17.5], [front, front + 0.5], BLACK],
      [[-19, -0.4], [18.6, 19.4], [front + 0.6, front + 1.5], CHROME],
    ]);
    for (let i = 0; i < 5; i += 1) {
      const x = -19 + i * 4;
      batch.addBox([x, x + 1.8], [21.6, 23.4], [front, front + 0.9], BLACK);
    }
    // Whistling kettle
    batch.addGeometry(
      new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)
        .scale(3.4, 4, 3.4)
        .translate(-4.5, 26.5, NORTH + 8),
      VINYL,
    );
    batch.addGeometry(
      new THREE.TorusGeometry(2.6, 0.35, 5, 12, Math.PI).translate(
        -4.5,
        29.6,
        NORTH + 8,
      ),
      BLACK,
    );
  }

  private addClock(batch: SceneryBatch, x: number, y: number, z: number): void {
    const add = (radius: number, depth: number, paint: THREE.Color) =>
      batch.addGeometry(
        new THREE.CylinderGeometry(radius, radius, depth, 20)
          .rotateX(Math.PI / 2)
          .translate(x, y, z + depth / 2),
        paint,
      );
    add(6, 1.4, VINYL);
    add(5, 1.6, PLATE);
    for (let hour = 0; hour < 12; hour += 1) {
      const angle = (hour * Math.PI) / 6;
      batch.addGeometry(
        new THREE.BoxGeometry(0.3, 0.9, 0.1)
          .translate(0, 4.2, 0)
          .rotateZ(angle)
          .translate(x, y, z + 1.65),
        BLACK,
      );
    }
    // Ten to four, time for a snack
    for (const [length, angle] of [
      [2.4, -2],
      [3.6, 1.05],
    ]) {
      batch.addGeometry(
        new THREE.BoxGeometry(0.36, length, 0.12)
          .translate(0, length / 2, 0)
          .rotateZ(angle)
          .translate(x, y, z + 1.7),
        BLACK,
      );
    }
  }

  /** Dresser with the good plates, along the ramp. */
  private addDresser(batch: SceneryBatch): void {
    const width = 62;
    const depth = 14;
    const dresser = createCabinets(
      [width, 27, depth],
      [
        ['door', 1],
        ['drawers', 1],
        ['door', 1],
        ['door', 1],
      ],
      { body: VENEER, front: VENEER_LIGHT, top: VENEER_DARK, handle: CREAM },
      2,
    );
    const half = width / 2;
    addBoxes(dresser, [
      [[-half, half], [27, 62], [0, 0.8], VENEER_DARK],
      [[-half, half], [61, 62.4], [0, 9.4], VENEER],
      [[-half, half], [36, 36.8], [0, 9], VENEER],
      [[-half, half], [48.4, 49.2], [0, 9], VENEER],
    ]);
    for (const x of [-half, -half / 3, half / 3, half]) {
      dresser.addBox([x - 0.5, x + 0.5], [27, 61], [0, 9], VENEER);
    }
    for (const y of [36.8, 49.2]) {
      // Plates leaning on the back, mugs hanging below the shelf
      for (let i = 0; i < 3; i += 1) {
        const x = -half + 5.5 + i * 7.2;
        for (const [radius, depthAt, paint] of [
          [3.3, 1.8, PLATE],
          [2.2, 2.1, y > 40 ? FRONT : VINYL],
          [1.9, 2.3, PLATE],
        ] as const) {
          dresser.addGeometry(
            new THREE.CylinderGeometry(radius, radius, 0.4, 16)
              .rotateX(Math.PI / 2 - 0.12)
              .translate(x, y + 3.4, depthAt),
            paint,
          );
        }
      }
      for (let i = 0; i < 3; i += 1) {
        const x = half - 4 - i * 5.4;
        dresser.addGeometry(
          new THREE.CylinderGeometry(1.7, 1.5, 3.4, 12).translate(
            x,
            y + 1.7,
            4.6,
          ),
          [FRONT, CREAM, CURTAIN][i],
        );
      }
      addBooks(dresser, this.prng, [-9.4, 9], y, [1, 6.5], 9);
    }
    place(batch, dresser, -11, FLOOR_Y, SOUTH, Math.PI);
  }

  /** Shelves with preserves at the end of the room. */
  private addPantry(batch: SceneryBatch): void {
    const pantry = new SceneryBatch();
    const half = 26;
    const depth = 11;
    for (const x of [-half, 0, half]) {
      pantry.addBox([x - 0.6, x + 0.6], [0, 58], [0, depth], OAK);
    }
    const jam = [0x8c2436, 0xc9772a, 0x6d7a2f, 0xd9b04a, 0x5b2a45].map(color);
    for (const y of [2, 15, 28, 41, 57]) {
      pantry.addBox([-half, half], [y, y + 1], [0, depth], OAK);
      if (y > 50) continue;
      for (let x = -half + 3.2; x < half - 2; x += 4.6) {
        if (Math.abs(x) < 2.4 || this.prng.next() < 0.15) continue;
        const height = this.prng.range(4.6, 6.6);
        const add = (
          radius: number,
          size: number,
          at: number,
          paint: THREE.Color,
        ) =>
          pantry.addGeometry(
            new THREE.CylinderGeometry(radius, radius, size, 8).translate(
              x,
              y + 1 + at + size / 2,
              depth - 4,
            ),
            paint,
          );
        add(1.9, height, 0, jam[Math.floor(this.prng.next() * jam.length)]);
        add(1.5, 0.9, height, this.prng.next() < 0.5 ? VINYL : CREAM);
      }
    }
    place(batch, pantry, EAST, FLOOR_Y, 14, -Math.PI / 2);
  }
}
