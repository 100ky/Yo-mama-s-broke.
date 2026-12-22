import { describe, expect, it } from 'vitest';
import { createPrng } from './prng';
import { COUNTDOWN_TICKS, SimulationWorld } from './SimulationWorld';
import { createTrack, LIVING_ROOM_TRACK, locateOnTrack } from './track';
import type { CarSnapshot, WorldSnapshot } from './types';

const track = createTrack(LIVING_ROOM_TRACK);
const FULL_THROTTLE = { throttle: 1, steer: 0, drift: false };

async function withWorld(
  run: (world: SimulationWorld) => void,
  seed = 123,
): Promise<void> {
  const world = await SimulationWorld.create(track, seed);
  try {
    run(world);
  } finally {
    world.dispose();
  }
}

function skipCountdown(world: SimulationWorld): WorldSnapshot {
  let latest = world.getSnapshot();
  while (latest.race.countdownTicks > 0) {
    latest = world.step({ throttle: 0, steer: 0, drift: false });
  }
  return latest;
}

/** Flat-out driver that aims at a point ahead and drifts through sharp bends. */
function autopilot(car: CarSnapshot) {
  const { x, z } = car.position;
  const { segment } = locateOnTrack(track, x, z);
  const target = track.samples[(segment + 5) % track.samples.length];
  const turn = Math.atan2(x - target.x, z - target.z) - car.yaw;
  const error = Math.atan2(Math.sin(turn), Math.cos(turn));
  return { throttle: 1, steer: -error * 3, drift: Math.abs(error) > 0.35 };
}

describe('createPrng', () => {
  it('generates deterministic sequences for the same seed', () => {
    const a = createPrng(42);
    const b = createPrng(42);

    const seqA = [a.next(), a.next(), a.next()];
    const seqB = [b.next(), b.next(), b.next()];

    expect(seqA).toEqual(seqB);
  });
});

describe('SimulationWorld', () => {
  it('holds the car on the grid until GO', async () => {
    await withWorld((world) => {
      const initial = world.getSnapshot();
      expect(initial.race.countdownTicks).toBe(COUNTDOWN_TICKS);
      expect(initial.cars[0].progress).toBeLessThan(0);

      let latest = initial;
      for (let i = 0; i < COUNTDOWN_TICKS; i += 1) {
        latest = world.step(FULL_THROTTLE);
      }
      expect(latest.race).toMatchObject({ countdownTicks: 0, timeMs: 0 });
      expect(latest.cars[0].progress).toBeCloseTo(initial.cars[0].progress, 3);

      latest = world.step(FULL_THROTTLE);
      expect(latest.race.timeMs).toBeGreaterThan(0);
      expect(latest.cars[0].speed).toBeGreaterThan(0);
    });
  });

  it('accelerates along the track when throttle is held', async () => {
    await withWorld((world) => {
      const initial = skipCountdown(world);
      let latest = initial;
      for (let i = 0; i < 60; i += 1) {
        latest = world.step(FULL_THROTTLE);
      }

      const car = latest.cars[0];
      expect(latest.tick).toBe(COUNTDOWN_TICKS + 60);
      expect(car.speed).toBeGreaterThan(5);
      expect(car.progress).toBeGreaterThan(initial.cars[0].progress + 5);
    });
  });

  it('changes yaw when steering while moving', async () => {
    await withWorld((world) => {
      const initial = skipCountdown(world);
      let latest = initial;
      for (let i = 0; i < 45; i += 1) {
        latest = world.step({ throttle: 1, steer: 1, drift: false });
      }
      expect(latest.cars[0].yaw).toBeLessThan(initial.cars[0].yaw - 0.3);
    });
  });

  it('runs a whole race and lets the car roll to a stop', async () => {
    await withWorld((world) => {
      let latest = skipCountdown(world);
      while (
        latest.cars[0].lapTimesMs.length < track.laps &&
        latest.race.timeMs < 120_000
      ) {
        latest = world.step(autopilot(latest.cars[0]));
      }

      const { lapTimesMs } = latest.cars[0];
      expect(lapTimesMs).toHaveLength(track.laps);
      for (const lapMs of lapTimesMs) {
        expect(lapMs).toBeGreaterThan(15_000);
        expect(lapMs).toBeLessThan(25_000);
      }

      for (let i = 0; i < 180; i += 1) {
        latest = world.step(FULL_THROTTLE);
      }
      expect(latest.cars[0].speed).toBeLessThan(0.5);
      expect(latest.cars[0].lapTimesMs).toBe(lapTimesMs);
    });
  });

  it('keeps the car between the walls whatever the driver does', async () => {
    for (const seed of [4, 11, 23]) {
      const prng = createPrng(seed);
      await withWorld((world) => {
        skipCountdown(world);
        for (let i = 0; i < 60; i += 1) {
          const input = {
            throttle: prng.next() < 0.85 ? 1 : -1,
            steer: Math.round(prng.range(-1.49, 1.49)),
            drift: prng.next() < 0.4,
          };
          for (let tick = 0; tick < 20; tick += 1) {
            const { x, z } = world.step(input).cars[0].position;
            const { lateral } = locateOnTrack(track, x, z);
            expect(Math.abs(lateral)).toBeLessThan(track.roadHalfWidth);
          }
        }
      }, seed);
    }
  });

  it('replays the same race after a restart', async () => {
    let world = await SimulationWorld.create(track, 7);
    const race = (): WorldSnapshot => {
      let latest = skipCountdown(world);
      for (let i = 0; i < 600; i += 1) {
        latest = world.step(autopilot(latest.cars[0]));
      }
      return latest;
    };

    try {
      const first = race();
      world = world.restart();
      expect(world.getSnapshot().tick).toBe(0);
      expect(race()).toEqual(first);
    } finally {
      world.dispose();
    }
  });
});
