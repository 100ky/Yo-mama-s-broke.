import { describe, expect, it } from 'vitest';
import { getStandings } from './standings';
import type { CarSnapshot } from './types';

const car = (
  id: string,
  place: number,
  lapTimesMs: readonly number[],
): CarSnapshot => ({
  id,
  place,
  lapTimesMs,
  position: { x: 0, y: 0, z: 0 },
  yaw: 0,
  up: { x: 0, y: 1, z: 0 },
  speed: 0,
  steer: 0,
  isDrifting: false,
  isGrounded: true,
  isHeld: false,
  impact: 0,
  damageMask: 0,
  hp: 100,
  maxHp: 100,
  heldItem: null,
  isBoosting: false,
  isStunned: false,
  wear: 0,
  progress: 0,
  lateral: 0,
  isWrongWay: false,
});

describe('getStandings', () => {
  it('lists cars by place and gives times only to those who have finished', () => {
    const cars = [
      car('last', 3, [21_000]),
      car('winner', 1, [20_000, 19_500]),
      car('second', 2, [19_000, 20_501]),
    ];
    const race = { totalLaps: 2, countdownTicks: 0, timeMs: 39_600 };
    expect(
      getStandings({ tick: 0, race, cars, pickups: [], hazards: [] }),
    ).toEqual([
      { id: 'winner', totalMs: 39_500 },
      { id: 'second', totalMs: 39_501 },
      { id: 'last', totalMs: null },
    ]);
  });
});
