import { describe, expect, it } from 'vitest';
import {
  buildRoadMesh,
  buildWallMeshes,
  createTrack,
  locateOnTrack,
  offsetFromCentre,
  type TriangleMesh,
} from './track';
import { LIVING_ROOM_TRACK, SNACK_TRACK, TRACKS } from './tracks';
import type { Vec3 } from './types';
import { addScaled, cross, normalize } from './vec3';

describe.each(TRACKS)('$name', (definition) => {
  const track = createTrack(definition);
  const { samples, spacing, roadHalfWidth } = track;
  const next = (i: number) => samples[(i + 1) % samples.length];
  const gap = (i: number, j: number) =>
    Math.hypot(samples[i].x - samples[j].x, samples[i].z - samples[j].z);

  it('forms a closed loop of evenly spaced samples', () => {
    for (let i = 0; i < samples.length; i += 1) {
      const step = gap(i, (i + 1) % samples.length);
      expect(step).toBeLessThanOrEqual(spacing + 1e-9);
      // A chord across a bend is slightly shorter than the arc
      expect(step).toBeGreaterThan(spacing * 0.98);
    }
  });

  it('keeps parts of the track apart, or high enough above each other', () => {
    const wallThickness = 1;
    const cameraAndDeck = 8;
    for (let i = 0; i < samples.length; i += 1) {
      for (let j = i + 1; j < samples.length; j += 1) {
        const along = Math.min(j - i, samples.length - (j - i)) * spacing;
        // Points on the same bend are close to each other by design
        if (along < Math.PI * 2 * roadHalfWidth) continue;
        if (Math.abs(samples[i].y - samples[j].y) > cameraAndDeck) continue;
        expect(gap(i, j)).toBeGreaterThan(2 * (roadHalfWidth + wallThickness));
      }
    }
  });

  it('is straight and nearly level where the cars wait for the start', () => {
    const grid = samples.filter((_, i) => {
      const distance = i * spacing;
      return distance < 5 || distance > track.length - 20;
    });
    for (const { curvature, y, hasRoad } of grid) {
      expect(curvature).toBe(0);
      expect(Math.abs(y - samples[0].y)).toBeLessThan(1);
      expect(hasRoad).toBe(true);
    }
  });

  it('climbs and falls gently and never to another height than its corners', () => {
    const heights = definition.corners.map(({ y = 0 }) => y);
    samples.forEach(({ y }, i) => {
      expect(y).toBeGreaterThanOrEqual(Math.min(...heights) - 1e-9);
      expect(y).toBeLessThanOrEqual(Math.max(...heights) + 1e-9);
      expect(Math.abs(next(i).y - y) / spacing).toBeLessThan(0.6);
    });
  });

  it('breaks off only at its jumps, which are short enough to fly over', () => {
    const jumps = definition.corners.filter(({ jump }) => jump);
    const edges = samples.filter(
      (sample, i) => sample.hasRoad && !next(i).hasRoad,
    );
    expect(edges).toHaveLength(jumps.length);
    const gaps = samples.filter(({ hasRoad }) => !hasRoad);
    expect(gaps.length * spacing).toBeLessThanOrEqual(jumps.length * 20);
  });
});

describe('createTrack', () => {
  const square = [
    { x: 40, z: 40, radius: 10 },
    { x: -40, z: 40, radius: 10 },
    { x: -40, z: -40, radius: 10 },
    { x: 40, z: -40, radius: 10 },
  ];

  it('rounds corners with arcs of the given radius', () => {
    const { length } = createTrack({ ...LIVING_ROOM_TRACK, corners: square });
    expect(length).toBeCloseTo(4 * 60 + 2 * Math.PI * 10, 6);
  });

  it('rejects arcs that do not fit between their corners', () => {
    const corners = square.map((corner) => ({ ...corner, radius: 41 }));
    expect(() => createTrack({ ...LIVING_ROOM_TRACK, corners })).toThrow(
      /overlap/,
    );
  });

  it('leads the road through the heights of its corners', () => {
    const [a, b, c, d] = square;
    const { samples, spacing } = createTrack({
      ...LIVING_ROOM_TRACK,
      corners: [a, { ...b, y: 12 }, { ...c, y: 12 }, d],
    });
    const quarter = samples.length / 4;
    const middleOfBend = (i: number) =>
      samples[Math.round((i + 0.5) * quarter)];
    expect([0, 1, 2, 3].map((i) => middleOfBend(i).y)).toEqual([0, 12, 12, 0]);
    expect(samples[Math.round(2 * quarter)].y).toBeCloseTo(12);
    expect(samples[Math.round(quarter)].y).toBeCloseTo(6, 0);

    // Without a kink that would throw a car up
    samples.forEach(({ y }, i) => {
      const before = samples.at(i - 1)?.y ?? 0;
      const after = samples[(i + 1) % samples.length].y;
      expect(Math.abs(after - 2 * y + before) / spacing ** 2).toBeLessThan(
        0.05,
      );
    });
  });

  it('rejects bends tighter than half of the road', () => {
    const corners = square.map((corner) => ({ ...corner, radius: 5 }));
    expect(() => createTrack({ ...LIVING_ROOM_TRACK, corners })).toThrow(
      /radius/,
    );
  });
});

describe('road and walls', () => {
  const track = createTrack(SNACK_TRACK);
  const { samples, roadHalfWidth, spacing } = track;

  function getTriangles({ vertices, indices }: TriangleMesh) {
    const at = (index: number): Vec3 => ({
      x: vertices[3 * index],
      y: vertices[3 * index + 1],
      z: vertices[3 * index + 2],
    });
    return Array.from({ length: indices.length / 3 }, (_, i) => {
      const [a, b, c] = [0, 1, 2].map((k) => at(indices[3 * i + k]));
      const normal = cross(addScaled(b, a, -1), addScaled(c, a, -1));
      return { corner: b, normal };
    });
  }

  it('covers everything but the gap with a surface that faces up', () => {
    const triangles = getTriangles(buildRoadMesh(track, 1));
    for (const { normal } of triangles) {
      expect(normalize(normal).y).toBeGreaterThan(0.8);
    }
    const covered = triangles.reduce(
      (sum, { normal }) => sum + normal.y / 2,
      0,
    );
    const length = samples.filter(({ hasRoad }) => hasRoad).length * spacing;
    const expected = length * 2 * (roadHalfWidth + 1);
    expect(covered / expected).toBeCloseTo(1, 2);
  });

  it('has walls alongside the road and leaves jump gaps open', () => {
    const expectedTriangles =
      2 * samples.filter(({ hasRoad }) => hasRoad).length;
    for (const wall of buildWallMeshes(track, 2, 1)) {
      const triangles = getTriangles(wall);
      expect(triangles).toHaveLength(expectedTriangles);
      for (const { corner, normal } of triangles) {
        const inside = addScaled(corner, normalize(normal), roadHalfWidth);
        const { lateral } = locateOnTrack(track, inside.x, inside.z);
        expect(Math.abs(lateral)).toBeLessThan(1);
      }
    }
  });
});

describe('locateOnTrack', () => {
  const track = createTrack(LIVING_ROOM_TRACK);
  const { samples, spacing } = track;

  it('finds the distance and the side of the centreline', () => {
    for (let i = 0; i < samples.length; i += 7) {
      for (const lateral of [-4, 0, 4]) {
        const { x, z } = offsetFromCentre(samples[i], lateral);
        const position = locateOnTrack(track, x, z);
        expect(position.lateral).toBeCloseTo(lateral, 0);
        expect(Math.abs(position.distance - i * spacing)).toBeLessThan(1);
      }
    }
  });

  it('wraps the search around the start line', () => {
    const { x, z } = samples[2];
    const position = locateOnTrack(track, x, z, samples.length - 1);
    expect(position.distance).toBeCloseTo(2 * spacing, 6);
  });
});
