import * as THREE from 'three';
import type { Track } from '../../sim/track';
import type { Lookout } from '../children/Children';
import { SceneryBatch } from '../SceneryBatch';
import {
  createNurseryWallpaperTexture,
  createParquetTexture,
  createRagRugTexture,
} from '../textures';
import {
  createCabinets,
  createDoor,
  createRadiator,
  createWindowView,
  place,
} from './furniture';
import { addCrayon, addRubberBall, addTeddy, TOY_COLORS } from './looseToys';
import { addFloor, addWall, FLOOR_Y, Room, WHITE } from './Room';
import { addSupports } from './supports';

const WEST = -225;
const EAST = 225;
const NORTH = -135;
const SOUTH = 135;

const color = (hex: number) => new THREE.Color(hex);
const CREAM = color(0xece2c6);
const OAK = color(0xb98348);
const MUSTARD = color(0xd9a032);
const RED = color(0xb9412f);
const TEAL = color(0x4b7f88);

/** Open playroom floor arena that scales cleanly around growing Make Way tracks. */
export class BuildRoom extends Room {
  readonly lookouts: readonly Lookout[];

  constructor(track: Track) {
    super();
    this.lookouts = [
      {
        x: -36,
        z: 96,
        faces: [-20, 28],
        posture: 'lying',
        hands: 'chin',
        from: 0,
        to: Math.round(track.length * 0.45),
      },
      {
        x: 36,
        z: -96,
        faces: [20, -28],
        posture: 'lying',
        hands: 'chin',
        from: Math.round(track.length * 0.45),
        to: Math.round(track.length * 0.9),
      },
    ];

    this.addFloors();
    this.addWalls();

    // Near batch only carries automatic supports under elevated player-built pieces
    const furniture = new SceneryBatch();
    addSupports(furniture, track, []);

    // Decorative props stay strictly outside |x| > 200 or |z| > 105 so track never clips them
    const background = new SceneryBatch();
    place(background, createDoor(CREAM, OAK), WEST, FLOOR_Y, 0, Math.PI / 2);
    place(
      background,
      createCabinets(
        [68, 28, 14],
        [
          ['door', 1],
          ['drawers', 1],
          ['both', 1],
          ['door', 1],
        ],
        { body: OAK, front: TEAL, top: CREAM },
      ),
      -120,
      FLOOR_Y,
      NORTH,
      0,
    );
    place(
      background,
      createCabinets(
        [64, 26, 14],
        [
          ['drawers', 1],
          ['door', 1],
          ['door', 1],
          ['drawers', 1],
        ],
        { body: OAK, front: MUSTARD, top: CREAM },
      ),
      60,
      FLOOR_Y,
      NORTH,
      0,
    );
    place(background, createRadiator(36, CREAM), -90, 4, SOUTH, Math.PI);
    addTeddy(background, -195, -112);
    addRubberBall(background, 198, -112, RED);
    addCrayon(background, 190, 114, 0.5, TOY_COLORS[0]);
    addCrayon(background, 178, 118, 1.3, TOY_COLORS[1]);
    addCrayon(background, -184, 116, 2.1, TOY_COLORS[2]);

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
    addFloor(rug, [-185, 185], [-90, 90], FLOOR_Y + 0.04, (x, z) => [
      x / 28,
      z / 28,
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
    place(view, createWindowView([52, 36]), EAST, 34, 0, -Math.PI / 2);
    this.addMesh(
      'room_window_view',
      view,
      new THREE.MeshBasicMaterial({ vertexColors: true }),
    );
  }
}
