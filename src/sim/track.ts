/** Bend of the centreline: the straights meeting here are joined by an arc. */
export interface TrackCorner {
  x: number;
  z: number;
  /** Centreline radius [m]; has to be larger than roadHalfWidth. */
  radius: number;
}

export interface TrackDefinition {
  name: string;
  laps: number;
  roadHalfWidth: number;
  /**
   * Corners in driving order. The start line is in the middle of the straight
   * that leads from the last corner back to the first one.
   */
  corners: readonly TrackCorner[];
}

export interface TrackSample {
  x: number;
  z: number;
  /** Unit vector of the driving direction. */
  dirX: number;
  dirZ: number;
  /** 1 / radius, positive in right-hand bends, 0 on straights. */
  curvature: number;
}

export interface Track {
  name: string;
  laps: number;
  roadHalfWidth: number;
  /** Length of the closed centreline [m]. */
  length: number;
  /** Centreline distance between neighbouring samples [m]. */
  spacing: number;
  /** Evenly spaced centreline points; samples[0] lies on the start line. */
  samples: readonly TrackSample[];
}

export interface TrackPosition {
  /** Nearest centreline segment, going from samples[segment] to the next one. */
  segment: number;
  /** Centreline distance from the start line, 0 <= distance < track.length. */
  distance: number;
  /** Distance from the centreline, positive to the right of it. */
  lateral: number;
}

export interface WallSegment {
  /** Centre of the wall box. */
  x: number;
  z: number;
  halfLength: number;
  /** Rotation around Y that points the local X axis along the wall. */
  yaw: number;
}

interface CentrelinePiece {
  length: number;
  sampleAt(distance: number): TrackSample;
}

const SAMPLE_SPACING = 2;
/** Segments checked on each side of the previous position (~8 m each way). */
const SEARCH_WINDOW = 4;

export const LIVING_ROOM_TRACK: TrackDefinition = {
  name: 'Obývák',
  laps: 3,
  roadHalfWidth: 5.5,
  corners: [
    { x: -66, z: 48, radius: 20 },
    { x: -76, z: 2, radius: 15 },
    { x: -40, z: -4, radius: 11 },
    { x: -46, z: -50, radius: 14 },
    { x: 6, z: -52, radius: 12 },
    { x: 6, z: 2, radius: 7.5 },
    { x: 21.5, z: 2, radius: 7.5 },
    { x: 24, z: -52, radius: 12 },
    { x: 74, z: -46, radius: 18 },
    { x: 68, z: 48, radius: 20 },
  ],
};

function linePiece(
  fromX: number,
  fromZ: number,
  dirX: number,
  dirZ: number,
  length: number,
): CentrelinePiece {
  return {
    length,
    sampleAt: (distance) => ({
      x: fromX + dirX * distance,
      z: fromZ + dirZ * distance,
      dirX,
      dirZ,
      curvature: 0,
    }),
  };
}

function arcPiece(
  fromX: number,
  fromZ: number,
  dirX: number,
  dirZ: number,
  radius: number,
  angle: number,
): CentrelinePiece {
  const side = Math.sign(angle);
  const centreX = fromX - dirZ * radius * side;
  const centreZ = fromZ + dirX * radius * side;
  return {
    length: radius * Math.abs(angle),
    sampleAt: (distance) => {
      const turned = (distance / radius) * side;
      const cos = Math.cos(turned);
      const sin = Math.sin(turned);
      const newDirX = dirX * cos - dirZ * sin;
      const newDirZ = dirZ * cos + dirX * sin;
      return {
        x: centreX + newDirZ * radius * side,
        z: centreZ - newDirX * radius * side,
        dirX: newDirX,
        dirZ: newDirZ,
        curvature: side / radius,
      };
    },
  };
}

function buildPieces(definition: TrackDefinition): CentrelinePiece[] {
  const { name, corners, roadHalfWidth } = definition;
  const count = corners.length;

  // edges[i] is the straight that arrives at corners[i]
  const edges = corners.map((corner, i) => {
    const prev = corners[(i + count - 1) % count];
    const length = Math.hypot(corner.x - prev.x, corner.z - prev.z);
    return {
      length,
      dirX: (corner.x - prev.x) / length,
      dirZ: (corner.z - prev.z) / length,
    };
  });

  const bends = corners.map((corner, i) => {
    if (corner.radius <= roadHalfWidth) {
      throw new Error(
        `Track "${name}": corner ${i} needs a radius above ${roadHalfWidth} m`,
      );
    }
    const arriving = edges[i];
    const leaving = edges[(i + 1) % count];
    // Positive angle = right-hand bend
    const angle = Math.atan2(
      arriving.dirX * leaving.dirZ - arriving.dirZ * leaving.dirX,
      arriving.dirX * leaving.dirX + arriving.dirZ * leaving.dirZ,
    );
    return {
      angle,
      radius: corner.radius,
      /** Part of both adjacent straights that the arc replaces. */
      tangent: corner.radius * Math.tan(Math.abs(angle) / 2),
    };
  });

  const pieces: CentrelinePiece[] = [];
  for (let i = 0; i < count; i += 1) {
    const prevCorner = corners[(i + count - 1) % count];
    const prevTangent = bends[(i + count - 1) % count].tangent;
    const { tangent, radius, angle } = bends[i];
    const { length, dirX, dirZ } = edges[i];

    const straight = length - prevTangent - tangent;
    if (straight < 0) {
      throw new Error(
        `Track "${name}": the arcs before and at corner ${i} overlap by ${(-straight).toFixed(1)} m`,
      );
    }

    // Lap distance starts on the start line, halfway along the first straight
    const skipped = i === 0 ? straight / 2 : 0;
    const fromX = prevCorner.x + dirX * (prevTangent + skipped);
    const fromZ = prevCorner.z + dirZ * (prevTangent + skipped);
    pieces.push(linePiece(fromX, fromZ, dirX, dirZ, straight - skipped));
    pieces.push(
      arcPiece(
        corners[i].x - dirX * tangent,
        corners[i].z - dirZ * tangent,
        dirX,
        dirZ,
        radius,
        angle,
      ),
    );
  }

  const last = corners[count - 1];
  const { dirX, dirZ } = edges[0];
  const { tangent } = bends[count - 1];
  pieces.push(
    linePiece(
      last.x + dirX * tangent,
      last.z + dirZ * tangent,
      dirX,
      dirZ,
      pieces[0].length,
    ),
  );
  return pieces;
}

export function createTrack(definition: TrackDefinition): Track {
  const pieces = buildPieces(definition);
  const length = pieces.reduce((sum, piece) => sum + piece.length, 0);
  const count = Math.round(length / SAMPLE_SPACING);
  const spacing = length / count;

  const samples: TrackSample[] = [];
  let pieceIndex = 0;
  let pieceStart = 0;
  for (let i = 0; i < count; i += 1) {
    const distance = i * spacing;
    while (distance > pieceStart + pieces[pieceIndex].length) {
      pieceStart += pieces[pieceIndex].length;
      pieceIndex += 1;
    }
    samples.push(pieces[pieceIndex].sampleAt(distance - pieceStart));
  }

  return {
    name: definition.name,
    laps: definition.laps,
    roadHalfWidth: definition.roadHalfWidth,
    length,
    spacing,
    samples,
  };
}

/** Point `lateral` metres to the right of a centreline sample. */
export function offsetFromCentre(
  sample: TrackSample,
  lateral: number,
): { x: number; z: number } {
  return {
    x: sample.x - sample.dirZ * lateral,
    z: sample.z + sample.dirX * lateral,
  };
}

/**
 * Projects a point onto the centreline. Pass the previous segment to search
 * only around it: that keeps a car on its own part of the track even where two
 * parts run close to each other.
 */
export function locateOnTrack(
  track: Track,
  x: number,
  z: number,
  previousSegment?: number,
): TrackPosition {
  const { samples, spacing } = track;
  const count = samples.length;
  const first =
    previousSegment === undefined ? 0 : previousSegment - SEARCH_WINDOW;
  const last =
    previousSegment === undefined ? count - 1 : previousSegment + SEARCH_WINDOW;

  let segment = 0;
  let along = 0;
  let side = 1;
  let nearestSq = Number.POSITIVE_INFINITY;

  for (let i = first; i <= last; i += 1) {
    const index = (i + count) % count;
    const a = samples[index];
    const b = samples[(index + 1) % count];
    const abX = b.x - a.x;
    const abZ = b.z - a.z;
    const apX = x - a.x;
    const apZ = z - a.z;
    const t = Math.max(
      0,
      Math.min(1, (apX * abX + apZ * abZ) / (abX * abX + abZ * abZ)),
    );
    const offX = apX - abX * t;
    const offZ = apZ - abZ * t;
    const distanceSq = offX * offX + offZ * offZ;
    if (distanceSq < nearestSq) {
      nearestSq = distanceSq;
      segment = index;
      along = index + t;
      side = abX * offZ - abZ * offX >= 0 ? 1 : -1;
    }
  }

  return {
    segment,
    distance: (along >= count ? along - count : along) * spacing,
    lateral: side * Math.sqrt(nearestSq),
  };
}

/**
 * Boxes lining both edges of the road, with their inner face exactly on the
 * edge. Straights become a single box, so cars do not catch on inner seams.
 */
export function buildWallSegments(
  track: Track,
  thickness: number,
): WallSegment[] {
  const { samples, roadHalfWidth } = track;
  const count = samples.length;
  const walls: WallSegment[] = [];

  for (const side of [-1, 1]) {
    let start = 0;
    while (start < count) {
      const { dirX: startDirX, dirZ: startDirZ } = samples[start];
      let end = start + 1;
      // Samples of one straight share the very same direction values
      while (
        end < count &&
        samples[(end + 1) % count].dirX === startDirX &&
        samples[(end + 1) % count].dirZ === startDirZ
      ) {
        end += 1;
      }
      const from = offsetFromCentre(samples[start], side * roadHalfWidth);
      const to = offsetFromCentre(samples[end % count], side * roadHalfWidth);
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      const dirX = (to.x - from.x) / length;
      const dirZ = (to.z - from.z) / length;
      const outward = (side * thickness) / 2;
      walls.push({
        x: (from.x + to.x) / 2 - dirZ * outward,
        z: (from.z + to.z) / 2 + dirX * outward,
        halfLength: length / 2,
        yaw: Math.atan2(-dirZ, dirX),
      });
      start = end;
    }
  }
  return walls;
}
