import { locateOnTrack, type Track, type TrackPosition } from './track';
import { TICK_MS } from './types';

/** Driving back this far [m] marks the car as going the wrong way. */
const WRONG_WAY_DISTANCE = 8;
/** Slower backward motion [m per tick] is only a car settling, ~1 m/s. */
const WRONG_WAY_MIN_STEP = 0.02;

/**
 * Turns the positions of one car into race progress. A lap counts only once the
 * car has covered the whole centreline, so crossing the start line backwards
 * and forwards again earns nothing.
 */
export class LapTracker {
  /** Centreline distance driven past the start line [m]; negative on the grid. */
  progress: number;
  lapTimesMs: readonly number[] = [];
  isWrongWay = false;
  /** When the current lap started; the total time once the car has finished. */
  lapStartMs = 0;

  private readonly track: Track;
  private position: TrackPosition;
  /** Forward crossings of the start line minus the backward ones. */
  private crossings: number;
  private furthestProgress: number;

  constructor(track: Track, x: number, z: number) {
    this.track = track;
    this.position = locateOnTrack(track, x, z);
    this.crossings = this.position.distance > track.length / 2 ? -1 : 0;
    this.progress = this.crossings * track.length + this.position.distance;
    this.furthestProgress = this.progress;
  }

  get isFinished(): boolean {
    return this.lapTimesMs.length >= this.track.laps;
  }

  get lateral(): number {
    return this.position.lateral;
  }

  /** Call once per tick with the time since GO at the end of that tick. */
  update(x: number, z: number, raceTimeMs: number): void {
    const { length } = this.track;
    const next = locateOnTrack(this.track, x, z, this.position.segment);
    const step = next.distance - this.position.distance;
    if (step < -length / 2) this.crossings += 1;
    if (step > length / 2) this.crossings -= 1;
    this.position = next;

    const previousProgress = this.progress;
    this.progress = this.crossings * length + next.distance;
    // Finished cars keep driving, only their laps no longer count
    if (this.isFinished) return;
    const moved = this.progress - previousProgress;

    this.furthestProgress = Math.max(this.furthestProgress, this.progress);
    this.isWrongWay =
      moved < -WRONG_WAY_MIN_STEP &&
      this.furthestProgress - this.progress > WRONG_WAY_DISTANCE;

    const lapEnd = (this.lapTimesMs.length + 1) * length;
    if (this.progress >= lapEnd) {
      // Interpolate the crossing inside this tick, otherwise lap times would
      // come in 16.7 ms steps. Whole milliseconds keep laps adding up to the total.
      const sinceLine = (this.progress - lapEnd) / moved;
      const crossedAtMs = Math.round(raceTimeMs - sinceLine * TICK_MS);
      this.lapTimesMs = [...this.lapTimesMs, crossedAtMs - this.lapStartMs];
      this.lapStartMs = crossedAtMs;
    }
  }
}
