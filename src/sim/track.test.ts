import { describe, expect, it } from 'vitest';
import {
  buildWallSegments,
  createTrack,
  LIVING_ROOM_TRACK,
  locateOnTrack,
  offsetFromCentre,
} from './track';

const track = createTrack(LIVING_ROOM_TRACK);
const { samples, spacing, roadHalfWidth } = track;

function gap(i: number, j: number): number {
  return Math.hypot(samples[i].x - samples[j].x, samples[i].z - samples[j].z);
}

describe('LIVING_ROOM_TRACK', () => {
  it('forms a closed loop of evenly spaced samples', () => {
    for (let i = 0; i < samples.length; i += 1) {
      const step = gap(i, (i + 1) % samples.length);
      expect(step).toBeLessThanOrEqual(spacing + 1e-9);
      // A chord across a bend is slightly shorter than the arc
      expect(step).toBeGreaterThan(spacing * 0.98);
    }
  });

  it('keeps neighbouring parts of the track apart', () => {
    const wallThickness = 1;
    for (let i = 0; i < samples.length; i += 1) {
      for (let j = i + 1; j < samples.length; j += 1) {
        const along = Math.min(j - i, samples.length - (j - i)) * spacing;
        // Points on the same bend are close to each other by design
        if (along < Math.PI * 2 * roadHalfWidth) continue;
        expect(gap(i, j)).toBeGreaterThan(2 * (roadHalfWidth + wallThickness));
      }
    }
  });

  it('is straight around the start line', () => {
    const gridAndRunOff = samples.filter((_, i) => {
      const distance = i * spacing;
      return distance < 25 || distance > track.length - 20;
    });
    expect(gridAndRunOff.every((sample) => sample.curvature === 0)).toBe(true);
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

  it('rejects bends tighter than half of the road', () => {
    const corners = square.map((corner) => ({ ...corner, radius: 5 }));
    expect(() => createTrack({ ...LIVING_ROOM_TRACK, corners })).toThrow(
      /radius/,
    );
  });
});

describe('locateOnTrack', () => {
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

describe('buildWallSegments', () => {
  it('puts the inner faces on the edges of the road', () => {
    const thickness = 1;
    for (const wall of buildWallSegments(track, thickness)) {
      const { lateral } = locateOnTrack(track, wall.x, wall.z);
      const innerFace = Math.abs(lateral) - thickness / 2;
      expect(Math.abs(innerFace - roadHalfWidth)).toBeLessThan(0.15);
    }
  });
});
