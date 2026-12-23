import * as THREE from 'three';
import { createPrng } from '../../sim/prng';
import type { Track } from '../../sim/track';
import type { CarSnapshot } from '../../sim/types';
import type { Lookout } from '../children/Children';
import { SceneryBatch } from '../SceneryBatch';
import {
  createBlackboardTexture,
  createNurseryWallpaperTexture,
  createParquetTexture,
  createRagRugTexture,
} from '../textures';
import { ball } from '../toys/shapes';
import {
  Aquarium,
  addAquariumBottom,
  addAquariumFrame,
  TANK,
} from './Aquarium';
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
  addCrayon,
  addGlobe,
  addHummingTop,
  addRockingHorse,
  addRubberBall,
  addTeddy,
  TOY_COLORS,
} from './looseToys';
import { addBoxes, addFloor, addWall, FLOOR_Y, Room, WHITE } from './Room';
import { addSupports, type Surface } from './supports';

const WEST = -108;
const EAST = 84;
const NORTH = -84;
const SOUTH = 84;

/** Low bookcase and a toy chest, both with the track across their tops. */
const BOOKCASE: Surface = { x: [2, 33], z: [-55, -37], y: 13 };
const CHEST: Surface = { x: [-36, -14], z: [38, 54.5], y: 10.4 };
/** Height of the lower bunk and the edge over which a child looks. */
const BUNK_Y = 14;
const BUNK_FRONT = NORTH + 26;

const color = (hex: number) => new THREE.Color(hex);
const CREAM = color(0xece2c6);
const OAK = color(0xb98348);
const OAK_DARK = color(0x8a5a30);
const VENEER = color(0xa56e48);
const PARCHMENT = color(0xf0e4c0);
const TEAL = color(0x4b7f88);
const ORANGE = color(0xcf6f35);
const MUSTARD = color(0xd9a032);
const RED = color(0xb9412f);
const PILLOW = color(0xf2ebda);
const BLACK = color(0x2a2726);
const GLASS = color(0x9fb8a8);
const CURTAIN = color(0x5e8a94);
const UNDERWATER = color(0x2f8a90);

const LOOKOUTS: readonly Lookout[] = [
  // Nose on the glass, seen from the tunnel
  {
    x: 11,
    z: -26,
    faces: [11, 0],
    posture: 'sitting',
    hands: 'glass',
    edge: [13, 8],
    from: 340,
    to: 74,
  },
  // Next to the landing
  {
    x: 14.5,
    z: 28,
    faces: [2, 0],
    posture: 'standing',
    hands: 'wave',
    from: 96,
    to: 262,
  },
  // On the lower bunk
  {
    x: -76,
    y: BUNK_Y,
    z: BUNK_FRONT - 9.5,
    faces: [-77, 0],
    posture: 'lying',
    hands: 'chin',
    from: 262,
    to: 368,
  },
  // On the floor behind the way out of the tunnel
  {
    x: 72,
    z: -25,
    faces: [36, 0],
    posture: 'lying',
    hands: 'chin',
    from: 368,
    to: 126,
  },
];

/** The room with the aquarium, around AQUARIUM_TRACK. */
export class ChildrensRoom extends Room {
  readonly lookouts = LOOKOUTS;
  private readonly prng = createPrng(27);
  private readonly aquarium = new Aquarium();

  constructor(track: Track) {
    super();
    this.addFloors();
    this.addWalls();
    this.root.add(this.aquarium.root);

    const furniture = new SceneryBatch();
    addAquariumFrame(furniture);
    this.addBookcase(furniture);
    this.addChest(furniture);
    this.addLooseToys(furniture);
    addSupports(furniture, track, [BOOKCASE, CHEST, TANK]);

    const background = new SceneryBatch();
    addAquariumBottom(background);
    this.addBunkBed(background);
    this.addDesk(background);
    this.addSouthSide(background);
    this.addWestSide(background);
    this.addFurniture(furniture, background);
  }

  private addFloors(): void {
    const parquet = new SceneryBatch();
    const plankTile = 17.6 * Math.SQRT2;
    addFloor(parquet, [WEST, EAST], [NORTH, SOUTH], FLOOR_Y, (x, z) => [
      (x + z) / plankTile,
      (x - z) / plankTile,
    ]);
    this.addMesh(
      'room_parquet',
      parquet,
      this.texturedMaterial(createParquetTexture()),
    );

    const rug = new SceneryBatch();
    addFloor(rug, [-70, -31], [-31, 31], FLOOR_Y + 0.045, (x, z) => [
      x / 26,
      z / 26,
    ]);
    this.addMesh('room_rug', rug, this.texturedMaterial(createRagRugTexture()));
  }

  private addWalls(): void {
    const papered = new SceneryBatch();
    const corners = [
      [WEST, SOUTH],
      [WEST, NORTH],
      [EAST, NORTH],
      [EAST, SOUTH],
    ] as const;
    corners.forEach((from, i) => {
      addWall(papered, from, corners[(i + 1) % corners.length], WHITE);
    });
    this.addMesh(
      'room_wallpaper',
      papered,
      this.texturedMaterial(createNurseryWallpaperTexture()),
    );

    const view = new SceneryBatch();
    place(view, createWindowView([44, 36]), EAST, 32, 6, -Math.PI / 2);
    this.addMesh(
      'room_window_view',
      view,
      new THREE.MeshBasicMaterial({ vertexColors: true }),
    );
  }

  /** Two beds above each other along the north wall. */
  private addBunkBed(batch: SceneryBatch): void {
    const [left, right] = [-104, -46];
    const back = NORTH + 1;
    for (const x of [left, right - 2]) {
      for (const z of [back, BUNK_FRONT - 2]) {
        batch.addBox([x, x + 2], [FLOOR_Y, 58], [z, z + 2], OAK);
      }
    }
    for (const [y, blanket] of [
      [BUNK_Y - 6, ORANGE],
      [40, TEAL],
    ] as const) {
      addBoxes(batch, [
        [[left, right], [y - 2.4, y + 1], [back, BUNK_FRONT], OAK],
        [
          [left + 2, right - 2],
          [y + 1, y + 4.6],
          [back + 1, BUNK_FRONT - 0.8],
          PILLOW,
        ],
        [
          [left + 14, right - 2.2],
          [y + 4.2, y + 6],
          [back + 0.8, BUNK_FRONT + 0.3],
          blanket,
        ],
        // Folded edge of the blanket
        [
          [left + 12, left + 17],
          [y + 4.4, y + 6.5],
          [back + 0.8, BUNK_FRONT + 0.4],
          PILLOW,
        ],
        [[left, right], [y + 8, y + 10], [back, back + 1], OAK],
      ]);
      batch.addGeometry(
        ball(4.4, 1.9, 7.4, 10).translate(
          left + 7.4,
          y + 6,
          (back + BUNK_FRONT) / 2,
        ),
        PILLOW,
      );
    }
    // Rail and ladder of the upper bunk
    batch.addBox(
      [left + 14, right],
      [49, 50.6],
      [BUNK_FRONT - 1.2, BUNK_FRONT],
      OAK,
    );
    for (const x of [right - 13, right - 4]) {
      batch.addBox(
        [x, x + 1.2],
        [FLOOR_Y, 50],
        [BUNK_FRONT, BUNK_FRONT + 1.2],
        OAK_DARK,
      );
    }
    for (const y of [8, 17, 26, 35]) {
      batch.addBox(
        [right - 12, right - 4],
        [y, y + 1.2],
        [BUNK_FRONT + 0.1, BUNK_FRONT + 1.1],
        OAK_DARK,
      );
    }

    // Paper flags on a string along the wall
    for (let i = 0; i < 12; i += 1) {
      const x = -36 + i * 7;
      const sag = Math.cos(((i - 5.5) / 6) * 1.4) * 5;
      batch.addGeometry(
        new THREE.CylinderGeometry(2.6, 0.1, 5, 3, 1)
          .rotateY(Math.PI / 6)
          .scale(1, 1, 0.1)
          .translate(x, 66 - sag, NORTH + 0.8),
        TOY_COLORS[i % TOY_COLORS.length],
      );
    }
    const wardrobe = createCabinets(
      [30, 62, 18],
      [
        ['door', 1],
        ['door', 1],
      ],
      { body: OAK_DARK, front: VENEER, top: OAK_DARK, handle: CREAM },
      2.4,
    );
    place(batch, wardrobe, 66, FLOOR_Y, NORTH);
  }

  /** Desk under the window, in the way of everybody who leaves the tunnel. */
  private addDesk(batch: SceneryBatch): void {
    addBoxes(batch, [
      [[64, EAST], [21.6, 23], [-16, 30], OAK],
      [[65, EAST], [18, 21.6], [-15, 29], OAK_DARK],
      [[66, EAST], [FLOOR_Y, 18], [16, 29], VENEER],
      [[65.4, 66], [10.6, 17.4], [16.6, 28.4], CREAM],
      [[65.4, 66], [2, 9.8], [16.6, 28.4], CREAM],
      [[65, 67], [FLOOR_Y, 18], [-15, -13], OAK_DARK],
      [[EAST - 3, EAST - 1], [FLOOR_Y, 18], [-15, -13], OAK_DARK],
      // Exercise books
      [[68, 74], [23, 23.4], [2, 10], RED],
      [[68.6, 74.6], [23.4, 23.8], [2.6, 10.4], PARCHMENT],
    ]);
    place(batch, createChair(OAK, TEAL), 57, FLOOR_Y, 5, Math.PI / 2 + 0.25);
    addGlobe(batch, [76, 23, -9]);
    place(
      batch,
      createWindow([44, 36], CREAM, CURTAIN),
      EAST,
      32,
      6,
      -Math.PI / 2,
    );

    // Lamp with a joint
    const add = (part: THREE.BufferGeometry, paint: THREE.Color) =>
      batch.addGeometry(part.translate(76, 23, 22), paint);
    add(
      new THREE.CylinderGeometry(2.4, 2.8, 0.9, 14).translate(0, 0.45, 0),
      RED,
    );
    add(
      new THREE.CylinderGeometry(0.3, 0.3, 9, 6)
        .rotateZ(-0.4)
        .translate(1.6, 4.8, 0),
      BLACK,
    );
    add(
      new THREE.CylinderGeometry(0.3, 0.3, 8, 6).rotateZ(1).translate(0, 11, 0),
      BLACK,
    );
    add(
      new THREE.CylinderGeometry(1, 3, 3.4, 14, 1, true)
        .rotateZ(-0.6)
        .translate(-4, 12, 0),
      RED,
    );
    add(ball(1.1, 1.1, 1.1, 8).translate(-3.8, 11.5, 0), PARCHMENT);
    for (const [z, lean, paint] of [
      [-2, 0.1, MUSTARD],
      [-2.6, -0.16, TEAL],
      [-1.6, -0.05, RED],
    ] as const) {
      batch.addGeometry(
        new THREE.CylinderGeometry(0.3, 0.3, 6, 6)
          .rotateX(lean)
          .translate(71, 27, z),
        paint,
      );
    }
    batch.addGeometry(
      new THREE.CylinderGeometry(1.5, 1.3, 3.6, 10).translate(71, 24.8, -2),
      ORANGE,
    );
  }

  /** Shelves with toys, the horse and a radiator. */
  private addSouthSide(batch: SceneryBatch): void {
    const shelves = new SceneryBatch();
    const half = 24;
    const depth = 13;
    for (const x of [-half, -8, 8, half]) {
      shelves.addBox([x - 0.6, x + 0.6], [0, 46], [0, depth], OAK);
    }
    shelves.addBox([-half, half], [0, 46], [0, 0.6], OAK_DARK);
    for (const y of [1, 16, 31, 45]) {
      shelves.addBox([-half, half], [y, y + 1], [0, depth], OAK);
    }
    addBooks(shelves, this.prng, [-23, -9], 17, [1, 10]);
    addBooks(shelves, this.prng, [9, 23], 32, [1, 10]);
    addBooks(shelves, this.prng, [-7, 7], 2, [1, 10]);
    for (const [x, y, size, paint] of [
      [-16, 2, 9, 1],
      [0, 17, 8, 2],
      [13, 17, 5, 0],
      [19, 17, 4, 3],
      [-16, 32, 7, 3],
      [-2.4, 32, 4.6, 4],
      [3.4, 32, 5.6, 0],
      [16, 2, 8, 1],
    ]) {
      shelves.addBox(
        [x - size / 2, x + size / 2],
        [y, y + size * 0.8],
        [3, 11],
        TOY_COLORS[paint],
      );
    }
    place(batch, shelves, 30, FLOOR_Y, SOUTH, Math.PI);
    addRockingHorse(batch, -32, 71, 1.62);
    place(batch, createRadiator(36, CREAM), -72, 4, SOUTH, Math.PI);
  }

  private addWestSide(batch: SceneryBatch): void {
    place(batch, createDoor(CREAM, GLASS), WEST, FLOOR_Y, -8, Math.PI / 2);

    // Blackboard on an easel at the end of the long way down
    const [x, z] = [-98, 46];
    for (const side of [-1, 1]) {
      batch.addGeometry(
        new THREE.BoxGeometry(1.2, 40, 1.2)
          .rotateZ(0.14)
          .translate(x + 1.4, 19.6, z + side * 14),
        OAK,
      );
      batch.addGeometry(
        new THREE.BoxGeometry(1.2, 40, 1.2)
          .rotateZ(-0.16)
          .translate(x - 5.6, 19.6, z + side * 12),
        OAK_DARK,
      );
    }
    batch.addBox([x + 2.2, x + 4.4], [10.6, 11.6], [z - 14, z + 14], OAK);

    const board = new SceneryBatch();
    const lean = 0.14;
    const corner = (across: number, up: number) => ({
      x: x + 3.4 - up * lean,
      y: 11.6 + up,
      z: z + across,
    });
    board.addQuad(
      [corner(13.4, 0), corner(-13.4, 0), corner(-13.4, 21), corner(13.4, 21)],
      WHITE,
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    );
    this.addMesh(
      'room_blackboard',
      board,
      this.texturedMaterial(createBlackboardTexture()),
    );
  }

  private addBookcase(batch: SceneryBatch): void {
    const [minX, maxX] = BOOKCASE.x;
    const [minZ, maxZ] = BOOKCASE.z;
    addBoxes(batch, [
      [[minX, maxX], [BOOKCASE.y - 1, BOOKCASE.y], [minZ, maxZ], OAK],
      [[minX, maxX], [FLOOR_Y, 1], [minZ, maxZ], OAK],
      [[minX, maxX], [1, BOOKCASE.y - 1], [minZ, minZ + 0.6], OAK_DARK],
    ]);
    const boards = [minX, minX + 10, minX + 20, maxX - 1];
    for (const x of boards) {
      batch.addBox([x, x + 1], [1, BOOKCASE.y - 1], [minZ, maxZ], OAK);
    }
    for (const x of boards.slice(0, 3)) {
      addBooks(
        batch,
        this.prng,
        [x + 1, x + 10],
        1,
        [minZ + 6, maxZ - 0.4],
        10.4,
      );
    }
  }

  private addChest(batch: SceneryBatch): void {
    const [minX, maxX] = CHEST.x;
    const [minZ, maxZ] = CHEST.z;
    addBoxes(batch, [
      [[minX, maxX], [FLOOR_Y, 8.6], [minZ, maxZ], TEAL],
      [[minX - 0.5, maxX + 0.5], [8.6, CHEST.y], [minZ - 0.5, maxZ + 0.5], OAK],
    ]);
    for (const z of [minZ - 0.3, maxZ]) {
      batch.addBox([minX, maxX], [3.4, 5.4], [z, z + 0.3], MUSTARD);
    }
  }

  /** Everything keeps clear of the track and of the children at the start. */
  private addLooseToys(batch: SceneryBatch): void {
    addTeddy(batch, -93, 10);
    addHummingTop(batch, -36, -30);
    addRubberBall(batch, 32, 26, RED);
    const cube = 2.6;
    const addCube = (x: number, y: number, z: number) =>
      batch.addTurnedBox(
        x,
        y,
        z,
        this.prng.range(-0.3, 0.3),
        [cube, cube, cube],
        TOY_COLORS[Math.floor(this.prng.next() * TOY_COLORS.length)],
      );
    for (let level = 0; level < 4; level += 1) {
      for (let i = 0; i < 4 - level; i += 1) {
        addCube(-55 + (i + level / 2) * (cube + 0.3), level * cube - 0.05, -48);
      }
    }
    for (const [x, z] of [
      [-39, 30],
      [-62, 34],
      [-20, -30],
      [-14, -44],
      [60, 38],
      [36, -20],
      [22, 38],
    ]) {
      addCube(x, -0.05, z);
    }
    for (const [x, z, yaw, shade] of [
      [-48, 33, 0.4, 0],
      [-51, 36, 1.5, 1],
      [-45, 37, 2.4, 2],
      [-22, -38, 0.7, 3],
    ]) {
      addCrayon(batch, x, z, yaw, TOY_COLORS[shade]);
    }
  }

  /** The fish swim; under the water everything is in a blue-green haze. */
  override followCars(cars: readonly CarSnapshot[]): void {
    this.aquarium.followCars(cars);
  }

  override animate(
    dt: number,
    camera: THREE.Vector3,
    haze: THREE.Fog,
    clearHaze: THREE.Fog,
  ): void {
    this.aquarium.animate(dt);
    const part = THREE.MathUtils.smoothstep(Aquarium.getDepth(camera), -3, 4);
    haze.color.lerpColors(clearHaze.color, UNDERWATER, part);
    haze.near = THREE.MathUtils.lerp(clearHaze.near, 8, part);
    haze.far = THREE.MathUtils.lerp(clearHaze.far, 105, part);
  }

  override dispose(): void {
    super.dispose();
    this.aquarium.dispose();
  }
}
