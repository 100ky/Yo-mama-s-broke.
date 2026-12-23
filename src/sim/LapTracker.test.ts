import { describe, expect, it } from 'vitest';
import { LapTracker } from './LapTracker';
import { createTrack } from './track';
import { LIVING_ROOM_TRACK } from './tracks';
import { TICK_MS } from './types';

const track = createTrack(LIVING_ROOM_TRACK);
const { samples, spacing, length, laps } = track;

/** Moves a point along the centreline at a constant speed. */
class CentrelineRunner {
  readonly tracker: LapTracker;
  distance: number;
  private tick = 0;

  constructor(startDistance: number) {
    this.distance = startDistance;
    const { x, z } = this.position();
    this.tracker = new LapTracker(track, x, z);
  }

  private position(): { x: number; z: number } {
    const along = ((this.distance % length) + length) % length;
    const index = Math.floor(along / spacing) % samples.length;
    const next = samples[(index + 1) % samples.length];
    const t = along / spacing - Math.floor(along / spacing);
    return {
      x: samples[index].x + (next.x - samples[index].x) * t,
      z: samples[index].z + (next.z - samples[index].z) * t,
    };
  }

  drive(metres: number, metresPerTick = 0.4): void {
    const ticks = Math.round(Math.abs(metres) / metresPerTick);
    for (let i = 0; i < ticks; i += 1) {
      this.distance += Math.sign(metres) * metresPerTick;
      this.tick += 1;
      const { x, z } = this.position();
      this.tracker.update(x, z, this.tick * TICK_MS);
    }
  }
}

describe('LapTracker', () => {
  it('starts with negative progress on the grid', () => {
    const { tracker } = new CentrelineRunner(-8);
    expect(tracker.progress).toBeCloseTo(-8, 6);
    expect(tracker.lapTimesMs).toEqual([]);
  });

  it('times laps more precisely than one tick', () => {
    const runner = new CentrelineRunner(0);
    runner.drive(length * 2 + 5);

    const lapMs = (length / 0.4) * TICK_MS;
    const [first, second] = runner.tracker.lapTimesMs;
    expect(runner.tracker.lapTimesMs).toHaveLength(2);
    expect(Math.abs(first - lapMs)).toBeLessThanOrEqual(1);
    expect(Math.abs(second - lapMs)).toBeLessThanOrEqual(1);
  });

  it('does not count reversing over the start line and back', () => {
    const runner = new CentrelineRunner(-8);
    for (let i = 0; i < 4; i += 1) {
      runner.drive(20);
      runner.drive(-20);
    }
    runner.drive(20);
    expect(runner.tracker.lapTimesMs).toEqual([]);
    expect(runner.tracker.progress).toBeCloseTo(12, 3);
  });

  it('does not count a lap driven backwards', () => {
    const runner = new CentrelineRunner(5);
    runner.drive(-length);
    runner.drive(length);
    expect(runner.tracker.lapTimesMs).toEqual([]);
  });

  it('reports the wrong way only while driving back', () => {
    const runner = new CentrelineRunner(30);
    runner.drive(-5);
    expect(runner.tracker.isWrongWay).toBe(false);
    runner.drive(-10);
    expect(runner.tracker.isWrongWay).toBe(true);
    runner.drive(1);
    expect(runner.tracker.isWrongWay).toBe(false);
  });

  it('counts the distance but no laps after the finish', () => {
    const runner = new CentrelineRunner(0);
    runner.drive(length * (laps + 1) + 5);
    expect(runner.tracker.isFinished).toBe(true);
    expect(runner.tracker.lapTimesMs).toHaveLength(laps);
    expect(runner.tracker.progress).toBeCloseTo(length * (laps + 1) + 5, 0);
  });
});
