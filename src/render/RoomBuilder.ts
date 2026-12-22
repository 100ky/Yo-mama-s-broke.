import * as THREE from 'three';
import { createPrng } from '../sim/prng';
import type { Vec3 } from '../sim/types';
import { addToys } from './roomToys';
import { SceneryBatch } from './SceneryBatch';
import {
  createLinoTexture,
  createParquetTexture,
  createRugTexture,
  createTestCardTexture,
  createWallpaperTexture,
} from './textures';

/*
 * The flat is built at the scale of a toy car, 1 unit = 3.125 cm (1:32). The
 * living room and the kitchen are placed around LIVING_ROOM_TRACK, so moving
 * the track means moving the doors and the table as well.
 */
const FLOOR_Y = -0.09;
const RUG_Y = -0.045;
const CEILING = 84;
const NORTH = -86;
const SOUTH = 82;
const WEST = -108;
const EAST = 108;
/** Both faces of the wall between the living room and the kitchen. */
const DIVIDER_WEST = 45.5;
const DIVIDER_EAST = 48.7;
const DOOR_TOP = 64;
/** The track leaves for the kitchen through one door and returns by the other. */
const DOORS: readonly (readonly [from: number, to: number])[] = [
  [-62, -36.4],
  [35.2, 60.8],
];

const color = (hex: number) => new THREE.Color(hex);
const WHITE = color(0xffffff);
const CREAM = color(0xece2c6);
const BLACK = color(0x2a2726);
const CHROME = color(0xc4c2ba);
const RADIATOR = color(0xb5ab90);
const VENEER = color(0x885839);
const VENEER_LIGHT = color(0xa56e48);
const VENEER_DARK = color(0x4d2f1e);
const OAK = color(0xa8733f);
const SKIRTING = color(0x5f3d26);
const SOFA = color(0xb35f2a);
const SOFA_LIGHT = color(0xc8783a);
const KITCHEN_WALL = color(0xcdd4b0);
const KITCHEN_FRONT = color(0x9dbdb6);
const WORKTOP = color(0x9a7a58);
const BOOK_COLORS = [
  0x7c2f28, 0x2f4a5c, 0xc79a45, 0x4d5b39, 0xd8c9a3, 0x8a5a3c, 0x3b3532,
].map(color);

type Box = readonly [
  x: readonly [number, number],
  y: readonly [number, number],
  z: readonly [number, number],
  color: THREE.Color,
];

/** The flat around the track: floors, walls, furniture and scattered toys. */
export class RoomBuilder {
  readonly root = new THREE.Group();
  private readonly prng = createPrng(20);
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  constructor() {
    this.root.name = 'room_root';
    this.addFloors();
    this.addWalls();

    const furniture = new SceneryBatch();
    this.addTable(furniture);
    this.addSofa(furniture);
    this.addTelevision(furniture);
    this.addWallUnit(furniture);
    this.addRadiator(furniture);
    this.addKitchen(furniture);
    addToys(furniture);
    this.addMesh(
      'room_furniture',
      furniture,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    ).castShadow = true;
  }

  private addMesh(
    name: string,
    batch: SceneryBatch,
    material: THREE.Material,
  ): THREE.Mesh {
    const geometry = batch.build();
    this.ownedGeometries.push(geometry);
    this.ownedMaterials.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.root.add(mesh);
    return mesh;
  }

  private texturedMaterial(texture: THREE.Texture): THREE.MeshLambertMaterial {
    this.ownedTextures.push(texture);
    return new THREE.MeshLambertMaterial({ map: texture });
  }

  private pick(colors: readonly THREE.Color[]): THREE.Color {
    return colors[Math.floor(this.prng.next() * colors.length)];
  }

  private addFloors(): void {
    const addFloor = (
      batch: SceneryBatch,
      [minX, maxX]: readonly [number, number],
      [minZ, maxZ]: readonly [number, number],
      y: number,
      uv: (x: number, z: number) => readonly [number, number],
    ) => {
      const corners: readonly [Vec3, Vec3, Vec3, Vec3] = [
        { x: minX, y, z: maxZ },
        { x: maxX, y, z: maxZ },
        { x: maxX, y, z: minZ },
        { x: minX, y, z: minZ },
      ];
      batch.addQuad(
        corners,
        WHITE,
        corners.map(({ x, z }) => uv(x, z)),
      );
    };

    // Planks 7 cm wide, laid diagonally
    const parquet = new SceneryBatch();
    const plankTile = 17.6 * Math.SQRT2;
    addFloor(
      parquet,
      [WEST, (DIVIDER_WEST + DIVIDER_EAST) / 2],
      [NORTH, SOUTH],
      FLOOR_Y,
      (x, z) => [(x + z) / plankTile, (x - z) / plankTile],
    );
    this.addMesh(
      'room_parquet',
      parquet,
      this.texturedMaterial(createParquetTexture()),
    );

    const lino = new SceneryBatch();
    addFloor(
      lino,
      [(DIVIDER_WEST + DIVIDER_EAST) / 2, EAST],
      [NORTH, SOUTH],
      FLOOR_Y,
      (x, z) => [x / 12.8, z / 12.8],
    );
    this.addMesh('room_lino', lino, this.texturedMaterial(createLinoTexture()));

    const rug = new SceneryBatch();
    const ring = 13.5;
    addFloor(rug, [-68, 13], [-20, 34], RUG_Y, (x, z) => [
      (x + 68) / ring,
      (z + 20) / ring,
    ]);
    this.addMesh('room_rug', rug, this.texturedMaterial(createRugTexture()));
  }

  private addWalls(): void {
    const papered = new SceneryBatch();
    const painted = new SceneryBatch();

    /** Ends are given left to right as seen from inside the room. */
    const addWall = (
      batch: SceneryBatch,
      [fromX, fromZ]: readonly [number, number],
      [toX, toZ]: readonly [number, number],
      tint: THREE.Color,
      bottom = FLOOR_Y,
      top = CEILING,
    ) => {
      const tile = 20;
      const length = Math.hypot(toX - fromX, toZ - fromZ) / tile;
      batch.addQuad(
        [
          { x: fromX, y: bottom, z: fromZ },
          { x: toX, y: bottom, z: toZ },
          { x: toX, y: top, z: toZ },
          { x: fromX, y: top, z: fromZ },
        ],
        tint,
        [
          [0, bottom / tile],
          [length, bottom / tile],
          [length, top / tile],
          [0, top / tile],
        ],
      );
    };
    const addSkirting = (
      [minX, maxX]: readonly [number, number],
      [minZ, maxZ]: readonly [number, number],
    ) => {
      painted.addBox([minX, maxX], [FLOOR_Y, 2.6], [minZ, maxZ], SKIRTING);
    };

    addWall(papered, [WEST, SOUTH], [WEST, NORTH], WHITE);
    addWall(papered, [WEST, NORTH], [DIVIDER_WEST, NORTH], WHITE);
    addWall(papered, [DIVIDER_WEST, SOUTH], [WEST, SOUTH], WHITE);
    addWall(painted, [DIVIDER_EAST, NORTH], [EAST, NORTH], KITCHEN_WALL);
    addWall(painted, [EAST, NORTH], [EAST, SOUTH], KITCHEN_WALL);
    addWall(painted, [EAST, SOUTH], [DIVIDER_EAST, SOUTH], KITCHEN_WALL);
    addSkirting([WEST, WEST + 0.6], [NORTH, SOUTH]);
    addSkirting([WEST, DIVIDER_WEST], [NORTH, NORTH + 0.6]);
    addSkirting([WEST, DIVIDER_WEST], [SOUTH - 0.6, SOUTH]);
    addSkirting([DIVIDER_EAST, EAST], [NORTH, NORTH + 0.6]);
    addSkirting([EAST - 0.6, EAST], [NORTH, SOUTH]);

    const addDivider = (minZ: number, maxZ: number, bottom?: number) => {
      const west = DIVIDER_WEST;
      const east = DIVIDER_EAST;
      addWall(papered, [west, minZ], [west, maxZ], WHITE, bottom);
      addWall(painted, [east, maxZ], [east, minZ], KITCHEN_WALL, bottom);
    };
    let wallFrom = NORTH;
    for (const [from, to] of DOORS) {
      addDivider(wallFrom, from);
      addSkirting([DIVIDER_WEST - 0.6, DIVIDER_EAST + 0.6], [wallFrom, from]);
      addDivider(from, to, DOOR_TOP);
      wallFrom = to;

      const frame = [DIVIDER_WEST - 0.8, DIVIDER_EAST + 0.8] as const;
      painted.addBox(
        frame,
        [FLOOR_Y, DOOR_TOP],
        [from - 1.6, from + 0.8],
        CREAM,
      );
      painted.addBox(frame, [FLOOR_Y, DOOR_TOP], [to - 0.8, to + 1.6], CREAM);
      painted.addBox(
        frame,
        [DOOR_TOP, DOOR_TOP + 2.4],
        [from - 1.6, to + 1.6],
        CREAM,
      );
      // Threshold under the track
      painted.addBox(frame, [FLOOR_Y, -0.03], [from, to], OAK);
    }
    addDivider(wallFrom, SOUTH);
    addSkirting([DIVIDER_WEST - 0.6, DIVIDER_EAST + 0.6], [wallFrom, SOUTH]);

    this.addMesh(
      'room_wallpaper',
      papered,
      this.texturedMaterial(createWallpaperTexture()),
    );
    this.addMesh(
      'room_walls',
      painted,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );
  }

  private addBoxes(batch: SceneryBatch, boxes: readonly Box[]): void {
    for (const [x, y, z, boxColor] of boxes) {
      batch.addBox(x, y, z, boxColor);
    }
  }

  /** The track runs under the dining table twice, between its legs. */
  private addTable(batch: SceneryBatch): void {
    this.addBoxes(batch, [
      [[-9, 38], [22, 24], [-43, -9], OAK],
      [[-7, 36], [19.5, 22], [-41, -40], VENEER],
      [[-7, 36], [19.5, 22], [-12, -11], VENEER],
      [[-7.6, -5.6], [FLOOR_Y, 22], [-41.6, -39.6], VENEER],
      [[34.6, 36.6], [FLOOR_Y, 22], [-41.6, -39.6], VENEER],
      [[-7.6, -5.6], [FLOOR_Y, 22], [-12.4, -10.4], VENEER],
      [[34.6, 36.6], [FLOOR_Y, 22], [-12.4, -10.4], VENEER],
    ]);
    for (const z of [-34, -17]) {
      this.addBoxes(batch, [
        [[-25, -11.5], [13, 14.4], [z - 6.5, z + 6.5], SOFA],
        [[-25, -11.5], [11.6, 13], [z - 6.5, z + 6.5], OAK],
        [[-25, -23.8], [20, 28], [z - 6.5, z + 6.5], OAK],
      ]);
      for (const legZ of [z - 6, z + 4.8]) {
        batch.addBox([-25, -23.8], [FLOOR_Y, 28], [legZ, legZ + 1.2], OAK);
        batch.addBox([-12.8, -11.6], [FLOOR_Y, 11.6], [legZ, legZ + 1.2], OAK);
      }
    }
  }

  private addSofa(batch: SceneryBatch): void {
    this.addBoxes(batch, [
      [[-40, 30], [3, 9], [-84, -62.5], SOFA],
      [[-35, 25], [9, 26], [-85, -78], SOFA],
      [[-40, -35], [3, 19], [-85, -62], SOFA_LIGHT],
      [[25, 30], [3, 19], [-85, -62], SOFA_LIGHT],
    ]);
    for (let i = 0; i < 3; i += 1) {
      const x = -34.8 + i * 20;
      batch.addBox([x, x + 19.6], [9, 13.6], [-78, -62], SOFA_LIGHT);
      batch.addBox([x + 0.4, x + 19.2], [14, 27], [-79, -75.5], SOFA_LIGHT);
    }
    for (const x of [-39, 27.5]) {
      for (const z of [-83, -65]) {
        batch.addBox([x, x + 1.5], [FLOOR_Y, 3], [z, z + 1.5], VENEER_DARK);
      }
    }
  }

  /** Low enough to be seen under the start gate, straight ahead of the grid. */
  private addTelevision(batch: SceneryBatch): void {
    const front = WEST + 14;
    this.addBoxes(batch, [
      [[WEST + 2, front], [5, 24], [30, 65], VENEER_LIGHT],
      [[front, front + 0.3], [6, 23], [31, 64], BLACK],
    ]);
    for (const y of [19.4, 15.7]) {
      batch.addGeometry(
        new THREE.CylinderGeometry(1.2, 1.3, 1.6, 16)
          .rotateZ(-Math.PI / 2)
          .translate(front + 0.7, y, 36.2),
        CHROME,
      );
    }
    for (const y of [7.4, 9, 10.6, 12.2]) {
      batch.addBox(
        [front + 0.3, front + 0.5],
        [y, y + 0.8],
        [32.5, 40],
        VENEER,
      );
    }
    for (const x of [WEST + 3, front - 2.5]) {
      for (const z of [32, 61.5]) {
        batch.addBox([x, x + 1.4], [FLOOR_Y, 5], [z, z + 1.4], VENEER_DARK);
      }
    }

    const screen = new SceneryBatch();
    const x = front + 0.4;
    screen.addQuad(
      [
        { x, y: 7, z: 62.5 },
        { x, y: 7, z: 42.5 },
        { x, y: 22, z: 42.5 },
        { x, y: 22, z: 62.5 },
      ],
      WHITE,
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    );
    const picture = createTestCardTexture();
    this.ownedTextures.push(picture);
    // Unlit, so that the picture glows
    this.addMesh(
      'room_tv_screen',
      screen,
      new THREE.MeshBasicMaterial({ map: picture }),
    );
  }

  /** Wall unit along the start straight: drawers, shelves with books, doors. */
  private addWallUnit(batch: SceneryBatch): void {
    const front = SOUTH - 13;
    const sectionWidth = 16;
    const sections = 6;
    const left = -62;
    const right = left + sections * sectionWidth;
    this.addBoxes(batch, [
      [[left, right], [2, 58], [SOUTH - 2, SOUTH - 0.6], VENEER_DARK],
      [[left, right], [FLOOR_Y, 2], [front + 1, SOUTH - 0.6], VENEER_DARK],
      [[left, right], [57, 58.4], [front, SOUTH - 0.6], VENEER],
    ]);
    for (let i = 0; i <= sections; i += 1) {
      const x = left + i * sectionWidth;
      batch.addBox([x - 0.5, x + 0.5], [2, 57], [front, SOUTH - 1], VENEER);
    }

    for (let i = 0; i < sections; i += 1) {
      const from = left + i * sectionWidth + 0.7;
      const to = from + sectionWidth - 1.4;
      const middle = (from + to) / 2;
      const addPanel = (bottom: number, top: number, knobY: number) => {
        batch.addBox(
          [from, to],
          [bottom, top],
          [front, front + 1],
          VENEER_LIGHT,
        );
        batch.addBox(
          [middle - 1.4, middle + 1.4],
          [knobY, knobY + 0.6],
          [front - 0.6, front],
          CREAM,
        );
      };
      if (i % 2 === 0) {
        for (const bottom of [2.6, 8.8, 15]) {
          addPanel(bottom, bottom + 5.6, bottom + 2.6);
        }
        addPanel(38, 56.6, 40);
        this.addBookRow(batch, from, to, 21.4, front);
      } else {
        addPanel(2.6, 20.6, 17);
        for (const shelfY of [21.4, 38]) {
          this.addBookRow(batch, from, to, shelfY, front);
        }
      }
      for (const shelfY of [20.6, 37.2]) {
        batch.addBox(
          [from, to],
          [shelfY, shelfY + 0.8],
          [front + 0.6, SOUTH - 1],
          VENEER,
        );
      }
    }
  }

  private addBookRow(
    batch: SceneryBatch,
    from: number,
    to: number,
    y: number,
    front: number,
  ): void {
    let x = from + 0.4;
    while (x < to - 2) {
      const thickness = this.prng.range(0.7, 1.7);
      const height = this.prng.range(7.5, 11.5);
      const depth = this.prng.range(1.6, 2.6);
      batch.addBox(
        [x, x + thickness],
        [y, y + height],
        [front + depth, SOUTH - 3],
        this.pick(BOOK_COLORS),
      );
      // Every now and then there is a gap where a book is missing
      x += thickness + (this.prng.next() < 0.12 ? 2.5 : 0.08);
    }
  }

  private addRadiator(batch: SceneryBatch): void {
    const wall = DIVIDER_WEST;
    batch.addBox([wall - 2.8, wall - 1.2], [4.6, 21.4], [1, 31], RADIATOR);
    for (let z = 0.8; z < 30; z += 2.1) {
      batch.addBox([wall - 4, wall - 1], [4, 22], [z, z + 1.7], CREAM);
    }
  }

  private addKitchen(batch: SceneryBatch): void {
    const front = EAST - 18;
    this.addBoxes(batch, [
      [[front + 2, EAST - 1], [FLOOR_Y, 3], [-66, 26], BLACK],
      [[front - 0.6, EAST - 1], [26.6, 28], [-66, 26], WORKTOP],
      [[front, EAST - 1], [3, 26.6], [-66, 26], CREAM],
    ]);
    const addDoor = (from: number, to: number, bottom: number, top: number) => {
      batch.addBox(
        [front - 0.5, front],
        [bottom, top],
        [from, to],
        KITCHEN_FRONT,
      );
      batch.addBox(
        [front - 1.1, front - 0.5],
        [top - 1.6, top - 1],
        [(from + to) / 2 - 1.6, (from + to) / 2 + 1.6],
        CHROME,
      );
    };
    for (const from of [-65.4, -50.2, 11]) {
      addDoor(from, from + 14.4, 4, 19.4);
      addDoor(from, from + 14.4, 20.2, 26);
    }
    for (const bottom of [4, 11.6, 19.2]) {
      addDoor(-7, 10.2, bottom, bottom + 6.8);
    }

    // Cooker with the oven door and a row of knobs
    this.addBoxes(batch, [
      [[front - 0.8, front], [3.4, 26.6], [-35, -8], CREAM],
      [[front - 1.2, front - 0.8], [6, 18], [-32, -11], BLACK],
      [[front - 2, front - 0.8], [19, 19.8], [-31, -12], CHROME],
    ]);
    for (let i = 0; i < 5; i += 1) {
      const z = -30 + i * 4.2;
      batch.addBox([front - 1.6, front - 0.8], [22, 23.8], [z, z + 1.8], BLACK);
    }

    // Fridge
    this.addBoxes(batch, [
      [[front - 1, EAST - 1], [1, 46], [30, 48], CREAM],
      [[front - 1.5, front - 1], [2, 32], [30.4, 47.6], WHITE],
      [[front - 1.5, front - 1], [33, 45], [30.4, 47.6], WHITE],
      [[front - 2.4, front - 1.5], [22, 30], [32, 33], CHROME],
      [[front - 2.4, front - 1.5], [35, 41], [32, 33], CHROME],
      [[front + 1, EAST - 2], [FLOOR_Y, 1], [31, 47], BLACK],
    ]);

    // Stool
    batch.addBox([50.5, 61], [13, 14.6], [-4, 6.5], SOFA);
    for (const x of [51, 59]) {
      for (const z of [-3.5, 4.5]) {
        batch.addBox([x, x + 1.4], [FLOOR_Y, 13], [z, z + 1.4], CHROME);
      }
    }

    this.addBalconyDoor(batch);
  }

  /** Glazed almost to the floor, the only place where the outside shows. */
  private addBalconyDoor(batch: SceneryBatch): void {
    const wall = SOUTH;
    this.addBoxes(batch, [
      [[58, 61], [2, 70], [wall - 1.4, wall], CREAM],
      [[73.5, 76.5], [2, 70], [wall - 1.4, wall], CREAM],
      [[89, 92], [2, 70], [wall - 1.4, wall], CREAM],
      [[58, 92], [2, 8], [wall - 1.4, wall], CREAM],
      [[58, 92], [66, 70], [wall - 1.4, wall], CREAM],
      [[52, 57.4], [4, 78], [wall - 3, wall - 1.4], SOFA_LIGHT],
      [[92.6, 98], [4, 78], [wall - 3, wall - 1.4], SOFA_LIGHT],
    ]);

    const glass = new SceneryBatch();
    const z = wall - 0.5;
    const addPane = (bottom: number, top: number, tint: THREE.Color) => {
      glass.addQuad(
        [
          { x: 91, y: bottom, z },
          { x: 59, y: bottom, z },
          { x: 59, y: top, z },
          { x: 91, y: top, z },
        ],
        tint,
      );
    };
    addPane(7, 22, color(0xb9cf9a));
    addPane(22, 67, color(0xd6ecf5));
    this.addMesh(
      'room_glass',
      glass,
      new THREE.MeshBasicMaterial({ vertexColors: true }),
    );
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
