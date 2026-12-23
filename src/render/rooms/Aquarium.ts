import * as THREE from 'three';
import { createPrng } from '../../sim/prng';
import { AQUARIUM_WATER_Y as WATER_Y } from '../../sim/tracks';
import type { CarSnapshot } from '../../sim/types';
import { SceneryBatch } from '../SceneryBatch';
import { createGravelTexture, createRipplesTexture } from '../textures';
import { ball } from '../toys/shapes';
import { addFloor, FLOOR_Y, WHITE } from './Room';
import type { Surface } from './supports';

/** The tank; a tunnel leads through its middle along the X axis. */
const HALF_X = 27;
const HALF_Z = 18;
const BOTTOM = 0.9;
const TOP = 26;

/** Upright walls of the tunnel up to here, an arch above. */
const ARCH_Y = 4.6;
const ARCH_RADIUS = 6.7;
const ARCH_SEGMENTS = 10;

const BUBBLES = 24;
/** Crown of drops that a falling toy throws up. */
const DROPS = 18;
const SPLASH_SECONDS = 0.95;

/** No tower of blocks can stand in the water. */
export const TANK: Surface = {
  x: [-HALF_X - 2, HALF_X + 2],
  z: [-HALF_Z - 2, HALF_Z + 2],
  y: Number.POSITIVE_INFINITY,
};

const color = (hex: number) => new THREE.Color(hex);
const PLASTIC = color(0x2f3a3f);
const STEEL = color(0xc9d2d0);
const RED = color(0xc23a2c);
const CREAM = color(0xf1e6c8);
const STONE = color(0xa79c88);
const STONE_DARK = color(0x7c7364);
const LEAF = color(0x4f8a4a);
const LEAF_LIGHT = color(0x86a94e);
const LEAF_RED = color(0x9a4f45);
const CANVAS = color(0xc9b184);
const BRASS = color(0xdcb052);
const GLASS = color(0x20343a);
const WOOD = color(0x7a4d2a);
const LAMP = color(0xf6fbf2);

/** Fish swims around an ellipse that keeps clear of the tunnel. */
interface Orbit {
  x: number;
  y: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  /** Angular speed [rad/s]; the sign is the direction. */
  speed: number;
  phase: number;
  size: number;
}

/** Outline of the tunnel seen along the X axis, from one wall to the other. */
function getArch(radius: number): THREE.Vector2[] {
  const points = [new THREE.Vector2(-radius, BOTTOM)];
  for (let i = 0; i <= ARCH_SEGMENTS; i += 1) {
    const angle = Math.PI * (1 - i / ARCH_SEGMENTS);
    points.push(
      new THREE.Vector2(
        Math.cos(angle) * radius,
        ARCH_Y + Math.sin(angle) * radius,
      ),
    );
  }
  points.push(new THREE.Vector2(radius, BOTTOM));
  return points;
}

/** Hoop around the tunnel; its bricks alternate between two colours. */
function addHoop(
  batch: SceneryBatch,
  x: number,
  width: number,
  thickness: number,
  [odd, even]: readonly [THREE.Color, THREE.Color],
): void {
  const inner = getArch(ARCH_RADIUS);
  const outer = getArch(ARCH_RADIUS + thickness);
  const at = (point: THREE.Vector2, side: number) => ({
    x: x + (side * width) / 2,
    y: point.y,
    z: point.x,
  });
  for (let i = 0; i + 1 < inner.length; i += 1) {
    const paint = i % 2 === 0 ? odd : even;
    const [a, b] = [inner[i], inner[i + 1]];
    const [c, d] = [outer[i], outer[i + 1]];
    batch.addQuad([at(a, -1), at(b, -1), at(b, 1), at(a, 1)], paint);
    batch.addQuad([at(c, 1), at(d, 1), at(d, -1), at(c, -1)], paint);
    batch.addQuad([at(a, 1), at(b, 1), at(d, 1), at(c, 1)], paint);
    batch.addQuad([at(c, -1), at(d, -1), at(b, -1), at(a, -1)], paint);
  }
}

/** Side walls of the tank have a hole for the tunnel. */
function addEndWall(batch: SceneryBatch, x: number, tint: THREE.Color): void {
  const wall = new THREE.Shape()
    .moveTo(-HALF_Z, BOTTOM)
    .lineTo(HALF_Z, BOTTOM)
    .lineTo(HALF_Z, WATER_Y)
    .lineTo(-HALF_Z, WATER_Y);
  wall.holes.push(new THREE.Path(getArch(ARCH_RADIUS)));
  batch.addGeometry(
    new THREE.ShapeGeometry(wall).rotateY(-Math.PI / 2).translate(x, 0, 0),
    tint,
  );
}

function createFishGeometry(isStriped: boolean): THREE.BufferGeometry {
  const batch = new SceneryBatch();
  const add = (
    part: THREE.BufferGeometry,
    at: readonly [number, number, number],
    paint: THREE.Color,
  ) => batch.addGeometry(part.translate(...at), paint);
  const height = isStriped ? 1.15 : 0.8;
  const fin = new THREE.Color(0.86, 0.72, 0.6);

  add(ball(0.42, height, 1.3, 8), [0, 0, 0], WHITE);
  const flat = (width: number, length: number) =>
    new THREE.ConeGeometry(width, length, 4).scale(0.22, 1, 1);
  add(flat(0.95, 1.3).rotateX(-Math.PI / 2), [0, 0, 1.65], fin);
  add(flat(0.7, 1.1).rotateX(0.7), [0, height + 0.15, 0.4], fin);
  add(flat(0.5, 0.8).rotateX(Math.PI - 0.7), [0, -height - 0.05, 0.4], fin);
  for (const side of [-1, 1]) {
    add(
      flat(0.3, 0.9)
        .rotateX(-1.2)
        .rotateY(side * 0.6),
      [side * 0.55, -0.25, 0],
      fin,
    );
    add(ball(0.12, 0.21, 0.21, 5), [side * 0.29, 0.16, -0.85], WHITE);
    add(
      new THREE.OctahedronGeometry(0.14).scale(0.7, 1, 1),
      [side * 0.37, 0.16, -0.9],
      PLASTIC,
    );
  }
  if (isStriped) {
    for (const [z, size] of [
      [-0.35, 0.98],
      [0.4, 0.97],
    ]) {
      add(
        new THREE.TorusGeometry(1, 0.1, 3, 10).scale(
          0.43 * size,
          height * size,
          1.6,
        ),
        [0, 0, z],
        PLASTIC,
      );
    }
  }
  return batch.build();
}

/** Tank with a road under the water. The fish have no idea what is going on. */
export class Aquarium {
  readonly root = new THREE.Group();
  private readonly ripples: THREE.CanvasTexture;
  private readonly schools: readonly {
    mesh: THREE.InstancedMesh;
    orbits: readonly Orbit[];
  }[];
  /** Bubbles and the drops of the last splash. */
  private readonly bubbles: THREE.InstancedMesh;
  private readonly areWet: boolean[] = [];
  private splashX = 0;
  private splashZ = 0;
  private splashTime = Number.NEGATIVE_INFINITY;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private time = 0;

  private readonly matrix = new THREE.Matrix4();
  private readonly scale = new THREE.Vector3();

  constructor() {
    this.root.name = 'aquarium';
    this.ripples = createRipplesTexture();
    this.addWater();
    this.addGravel();
    this.schools = this.addFish();
    this.bubbles = this.addBubbles();
    this.animate(0);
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
    mesh.matrixAutoUpdate = false;
    this.root.add(mesh);
    return mesh;
  }

  /** See-through surfaces are drawn after everything that is behind them. */
  private addClear(
    name: string,
    batch: SceneryBatch,
    order: number,
    look: THREE.MeshBasicMaterialParameters,
  ): void {
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      ...look,
    });
    this.addMesh(name, batch, material).renderOrder = order;
  }

  private addWater(): void {
    const surface = new SceneryBatch();
    addFloor(surface, [-HALF_X, HALF_X], [-HALF_Z, HALF_Z], WATER_Y, (x, z) => [
      x / 18,
      z / 18,
    ]);
    this.ownedTextures.push(this.ripples);
    this.addClear('aquarium_surface', surface, 2, {
      map: this.ripples,
      opacity: 0.62,
    });

    const tunnel = new SceneryBatch();
    const arch = getArch(ARCH_RADIUS + 0.1);
    for (let i = 0; i + 1 < arch.length; i += 1) {
      const [a, b] = [arch[i], arch[i + 1]];
      tunnel.addQuad(
        [
          { x: -HALF_X, y: a.y, z: a.x },
          { x: HALF_X, y: a.y, z: a.x },
          { x: HALF_X, y: b.y, z: b.x },
          { x: -HALF_X, y: b.y, z: b.x },
        ],
        WHITE,
      );
    }
    this.addClear('aquarium_tunnel', tunnel, 1, {
      color: 0xa8e0dc,
      opacity: 0.14,
    });

    const walls = new SceneryBatch();
    addEndWall(walls, -HALF_X, WHITE);
    addEndWall(walls, HALF_X, WHITE);
    const addSide = (z: number, bottom: number, top: number) =>
      walls.addQuad(
        [
          { x: -HALF_X, y: bottom, z },
          { x: HALF_X, y: bottom, z },
          { x: HALF_X, y: top, z },
          { x: -HALF_X, y: top, z },
        ],
        WHITE,
      );
    for (const z of [-HALF_Z, HALF_Z]) {
      addSide(z, BOTTOM, WATER_Y);
    }
    this.addClear('aquarium_walls', walls, 3, {
      color: 0x3f9fa3,
      opacity: 0.3,
    });
  }

  private addGravel(): void {
    const gravel = new SceneryBatch();
    const texture = createGravelTexture();
    this.ownedTextures.push(texture);
    for (const side of [-1, 1]) {
      const [near, far] = [side * ARCH_RADIUS, side * (HALF_Z - 0.2)];
      addFloor(
        gravel,
        [-HALF_X + 0.2, HALF_X - 0.2],
        [Math.min(near, far), Math.max(near, far)],
        BOTTOM + 0.15,
        (x, z) => [x / 7, z / 7],
      );
    }
    this.addMesh(
      'aquarium_gravel',
      gravel,
      new THREE.MeshLambertMaterial({ map: texture }),
    ).receiveShadow = true;
  }

  private addFish(): Aquarium['schools'] {
    const prng = createPrng(41);
    const swarm = (count: number, sizes: readonly [number, number]) =>
      Array.from({ length: count }, (_, i): Orbit => {
        // By turns above the tunnel and on its two sides
        const place = i % 3;
        const isAbove = place === 0;
        const side = place === 1 ? -1 : 1;
        return {
          x: prng.range(-6, 6),
          y: isAbove ? prng.range(14, 20) : prng.range(4, 13),
          z: isAbove ? prng.range(-3, 3) : side * prng.range(11.6, 12.6),
          radiusX: prng.range(10, 18),
          radiusZ: isAbove ? prng.range(5, 12) : prng.range(1.4, 3.4),
          speed: prng.range(0.25, 0.5) * (prng.next() < 0.5 ? -1 : 1),
          phase: prng.range(0, Math.PI * 2),
          size: prng.range(...sizes),
        };
      });
    // The big goldfish keeps turning around right next to the tunnel
    const goldfish = swarm(8, [0.9, 1.4]);
    goldfish.push({
      x: 0,
      y: 8,
      z: -12.4,
      radiusX: 17,
      radiusZ: 2.6,
      speed: 0.3,
      phase: 0.6,
      size: 2.9,
    });

    const add = (
      name: string,
      isStriped: boolean,
      orbits: readonly Orbit[],
      colors: readonly number[],
    ) => {
      const geometry = createFishGeometry(isStriped);
      const material = new THREE.MeshLambertMaterial({ vertexColors: true });
      this.ownedGeometries.push(geometry);
      this.ownedMaterials.push(material);
      const mesh = new THREE.InstancedMesh(geometry, material, orbits.length);
      mesh.name = name;
      // The fish move, the tank they are in does not
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 12, 0), 33);
      orbits.forEach((_, i) => {
        mesh.setColorAt(i, color(colors[i % colors.length]));
      });
      this.root.add(mesh);
      return { mesh, orbits };
    };
    return [
      add('goldfish', false, goldfish, [0xf08a2c, 0xe8622a, 0xf2b13a]),
      add(
        'angelfish',
        true,
        swarm(6, [0.9, 1.5]),
        [0xf0ead2, 0x7fb6c9, 0xf2d568],
      ),
    ];
  }

  private addBubbles(): THREE.InstancedMesh {
    const geometry = new THREE.IcosahedronGeometry(1);
    const material = new THREE.MeshBasicMaterial({
      color: 0xe4fbf7,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.ownedGeometries.push(geometry);
    this.ownedMaterials.push(material);
    const mesh = new THREE.InstancedMesh(geometry, material, BUBBLES + DROPS);
    mesh.name = 'bubbles';
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 12, 0), 33);
    this.root.add(mesh);
    return mesh;
  }

  /** The fish swim, bubbles rise and light plays on the surface. */
  animate(dt: number): void {
    this.time += dt;
    const { time, matrix, scale } = this;
    this.ripples.offset.set(time * 0.012, Math.sin(time * 0.3) * 0.03);

    for (const { mesh, orbits } of this.schools) {
      for (let i = 0; i < orbits.length; i += 1) {
        const { x, y, z, radiusX, radiusZ, speed, phase, size } = orbits[i];
        const angle = phase + speed * time;
        const turn = Math.sign(speed);
        const alongX = -Math.sin(angle) * radiusX * turn;
        const alongZ = Math.cos(angle) * radiusZ * turn;
        const wiggle = Math.sin(time * (11 - size * 2) + phase) * 0.2;
        matrix
          .makeRotationY(Math.atan2(-alongX, -alongZ) + wiggle)
          .scale(scale.setScalar(size))
          .setPosition(
            x + Math.cos(angle) * radiusX,
            y + Math.sin(time * 0.6 + phase) * 0.8,
            z + Math.sin(angle) * radiusZ,
          );
        mesh.setMatrixAt(i, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < BUBBLES; i += 1) {
      const [sourceX, sourceY, sourceZ] = BUBBLE_SOURCES[i % 3];
      const risen = (time * 0.22 + i * 0.37) % 1;
      matrix
        .makeScale(1, 1, 1)
        .scale(scale.setScalar(0.14 + risen * 0.24))
        .setPosition(
          sourceX + Math.sin(time * 3 + i * 1.7) * 0.5 * risen,
          sourceY + (WATER_Y - 0.4 - sourceY) * risen,
          sourceZ + Math.cos(time * 2.3 + i) * 0.5 * risen,
        );
      this.bubbles.setMatrixAt(i, matrix);
    }

    const elapsed = time - this.splashTime;
    for (let i = 0; i < DROPS; i += 1) {
      const angle = (i * 2 * Math.PI) / DROPS;
      const reach = 1.2 + (2.5 + (i % 3) * 1.6) * elapsed;
      const height = (9 + (i % 2) * 4) * elapsed - 14 * elapsed * elapsed;
      const isFlying = elapsed < SPLASH_SECONDS && height > -0.5;
      const size = isFlying ? 0.28 + (i % 3) * 0.12 : 0;
      matrix
        .makeScale(size, size * 1.5, size)
        .setPosition(
          this.splashX + Math.cos(angle) * reach,
          WATER_Y + height,
          this.splashZ + Math.sin(angle) * reach,
        );
      this.bubbles.setMatrixAt(BUBBLES + i, matrix);
    }
    this.bubbles.instanceMatrix.needsUpdate = true;
  }

  /** A toy makes a splash when it falls in and when a hand takes it out. */
  followCars(cars: readonly CarSnapshot[]): void {
    for (let i = 0; i < cars.length; i += 1) {
      const { x, y, z } = cars[i].position;
      const isWet =
        Math.abs(x) < HALF_X &&
        Math.abs(z) < HALF_Z &&
        y < WATER_Y &&
        y > ARCH_Y + ARCH_RADIUS;
      if (isWet !== (this.areWet[i] ?? false)) {
        this.splashX = x;
        this.splashZ = z;
        this.splashTime = this.time;
      }
      this.areWet[i] = isWet;
    }
  }

  /** How deep a point is in the water [m], negative outside of it. */
  static getDepth({ x, y, z }: THREE.Vector3): number {
    return Math.min(HALF_X - Math.abs(x), HALF_Z - Math.abs(z), WATER_Y - y);
  }

  dispose(): void {
    for (const { mesh } of this.schools) {
      mesh.dispose();
    }
    this.bubbles.dispose();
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

/** Helmet of the diver, the air stone and a crack between the stones. */
const BUBBLE_SOURCES: readonly (readonly [x: number, y: number, z: number])[] =
  [
    [-13.4, 8.6, 12.4],
    [21.5, 1.4, 9.5],
    [-9, 2.4, -11],
  ];

function addPlant(
  batch: SceneryBatch,
  [x, z]: readonly [number, number],
  height: number,
  paints: readonly THREE.Color[],
  seed: number,
): void {
  const prng = createPrng(seed);
  for (let i = 0; i < 8; i += 1) {
    const size = height * prng.range(0.6, 1);
    batch.addGeometry(
      new THREE.ConeGeometry(prng.range(0.55, 0.85), size, 4, 1, true)
        .scale(1, 1, 0.35)
        .translate(0, size / 2, 0)
        .rotateZ(prng.range(-0.16, 0.16))
        .rotateY(prng.range(0, Math.PI))
        .translate(
          x + prng.range(-1.5, 1.5),
          BOTTOM,
          z + prng.range(-1.2, 1.2),
        ),
      paints[i % paints.length],
    );
  }
}

/** Ruin of a castle, as every proper aquarium has one. */
function addCastle(batch: SceneryBatch, x: number, z: number): void {
  const addTower = (
    atX: number,
    atZ: number,
    radius: number,
    height: number,
  ) => {
    batch.addGeometry(
      new THREE.CylinderGeometry(radius, radius * 1.12, height, 10).translate(
        atX,
        BOTTOM + height / 2,
        atZ,
      ),
      STONE,
    );
    for (let i = 0; i < 6; i += 1) {
      const angle = (i * Math.PI) / 3;
      batch.addTurnedBox(
        atX + Math.cos(angle) * radius,
        BOTTOM + height,
        atZ - Math.sin(angle) * radius,
        angle,
        [0.7, 1.1, 1.1],
        STONE,
      );
    }
    batch.addBox(
      [atX - 0.45, atX + 0.45],
      [BOTTOM + height * 0.6, BOTTOM + height * 0.6 + 1.6],
      [atZ + radius - 0.5, atZ + radius + 0.12],
      GLASS,
    );
  };
  addTower(x + 3, z - 0.6, 2.5, 9);
  addTower(x - 3.6, z, 1.9, 6);
  batch.addBox(
    [x - 3, x + 2],
    [BOTTOM, BOTTOM + 4.4],
    [z - 0.9, z + 0.6],
    STONE_DARK,
  );
  batch.addBox(
    [x - 1.6, x + 0.4],
    [BOTTOM, BOTTOM + 2.8],
    [z + 0.5, z + 0.7],
    GLASS,
  );
}

/** Diver in a brass helmet; air comes out of it. */
function addDiver(batch: SceneryBatch, x: number, z: number): void {
  const add = (
    part: THREE.BufferGeometry,
    at: readonly [number, number, number],
    paint: THREE.Color,
  ) =>
    batch.addGeometry(
      part
        .translate(...at)
        .rotateY(2.5)
        .translate(x, BOTTOM, z),
      paint,
    );
  for (const side of [-1, 1]) {
    add(ball(0.75, 0.55, 1.1, 8), [side * 0.8, 0.5, -0.2], BRASS);
    add(
      new THREE.CylinderGeometry(0.62, 0.7, 2.4, 8),
      [side * 0.75, 1.9, 0],
      CANVAS,
    );
    add(
      new THREE.CapsuleGeometry(0.5, 1.9, 2, 7).rotateZ(side * 0.75),
      [side * 1.8, 4.3, -0.2],
      CANVAS,
    );
  }
  add(ball(1.55, 1.9, 1.15, 10), [0, 4, 0], CANVAS);
  add(new THREE.CylinderGeometry(1.2, 1.5, 0.7, 10), [0, 5.6, 0], BRASS);
  add(ball(1.5, 1.5, 1.5, 12), [0, 6.9, 0], BRASS);
  add(
    new THREE.CylinderGeometry(0.85, 0.85, 0.5, 10).rotateX(Math.PI / 2),
    [0, 6.95, -1.35],
    STONE,
  );
  add(
    new THREE.CylinderGeometry(0.66, 0.66, 0.55, 10).rotateX(Math.PI / 2),
    [0, 6.95, -1.38],
    GLASS,
  );
}

function addTreasure(batch: SceneryBatch, x: number, z: number): void {
  const add = (part: THREE.BufferGeometry, paint: THREE.Color) =>
    batch.addGeometry(part.rotateY(0.4).translate(x, BOTTOM, z), paint);
  add(new THREE.BoxGeometry(4.6, 2.2, 3).translate(0, 1.1, 0), WOOD);
  add(
    new THREE.CylinderGeometry(1.5, 1.5, 4.6, 8, 1, false, 0, Math.PI)
      .rotateZ(Math.PI / 2)
      .rotateX(1.9)
      .translate(0, 2.9, 1.9),
    WOOD,
  );
  for (const at of [-1.8, 1.8]) {
    add(new THREE.BoxGeometry(0.4, 2.3, 3.1).translate(at, 1.1, 0), BRASS);
  }
  for (const [atX, atZ, size] of [
    [-1.1, 0, 0.9],
    [0.4, 0.3, 1.1],
    [1.4, -0.4, 0.7],
  ]) {
    add(ball(size, size * 0.7, size, 7).translate(atX, 2.2, atZ), BRASS);
  }
}

/** Rims of the tank and hoops of the tunnel, whose shadows run over the cars. */
export function addAquariumFrame(batch: SceneryBatch): void {
  // Base, rims and corners
  batch.addBox(
    [-HALF_X - 0.8, HALF_X + 0.8],
    [FLOOR_Y, BOTTOM],
    [-HALF_Z - 0.8, HALF_Z + 0.8],
    PLASTIC,
  );
  for (const side of [-1, 1]) {
    const x = side * HALF_X;
    const z = side * HALF_Z;
    batch.addBox(
      [-HALF_X - 0.5, HALF_X + 0.5],
      [TOP - 1, TOP],
      [z - 0.5, z + 0.5],
      PLASTIC,
    );
    batch.addBox(
      [x - 0.5, x + 0.5],
      [TOP - 1, TOP],
      [-HALF_Z, HALF_Z],
      PLASTIC,
    );
    for (const cornerZ of [-HALF_Z, HALF_Z]) {
      batch.addBox(
        [x - 0.3, x + 0.3],
        [BOTTOM, TOP],
        [cornerZ - 0.3, cornerZ + 0.3],
        PLASTIC,
      );
    }
    // Lamps across the tank, on both sides of the jump
    const lamp = side * 17;
    batch.addBox(
      [lamp - 2, lamp + 2],
      [TOP, TOP + 1.8],
      [-HALF_Z - 0.6, HALF_Z + 0.6],
      PLASTIC,
    );
    batch.addBox(
      [lamp - 1.6, lamp + 1.6],
      [TOP - 0.2, TOP],
      [-HALF_Z + 1, HALF_Z - 1],
      LAMP,
    );
    addHoop(batch, side * (HALF_X + 0.3), 1.6, 1.3, [RED, CREAM]);
  }
  for (const x of [-18, -9, 0, 9, 18]) {
    addHoop(batch, x, 0.7, 0.45, [STEEL, STEEL]);
  }
}

/** What lies on the bottom and grows from it. */
export function addAquariumBottom(batch: SceneryBatch): void {
  addCastle(batch, 20.5, -11.5);
  addDiver(batch, -13.4, 12.4);
  addTreasure(batch, 7, 12.6);
  for (const [x, z, size] of [
    [-9.5, -11.4, 2.5],
    [-6.6, -13, 1.6],
    [1.5, 14, 1.7],
    [21.5, 9.6, 1.5],
    [25, 14.5, 2.2],
  ]) {
    batch.addGeometry(
      new THREE.DodecahedronGeometry(size)
        .scale(1.2, 0.8, 1)
        .rotateY(x)
        .translate(x, BOTTOM + size * 0.4, z),
      STONE_DARK,
    );
  }
  const green = [LEAF, LEAF_LIGHT];
  addPlant(batch, [-23, -13.5], 15, green, 51);
  addPlant(batch, [-18.5, -10], 10, [LEAF_LIGHT, LEAF_RED], 52);
  addPlant(batch, [-22.5, 10.5], 14, green, 53);
  addPlant(batch, [-4.5, 13.5], 11, [LEAF_RED, LEAF], 54);
  addPlant(batch, [14.5, 11.5], 13, green, 55);
  addPlant(batch, [12, -14.5], 5, [LEAF_LIGHT], 56);
  addPlant(batch, [25, -15], 14, green, 57);
}
