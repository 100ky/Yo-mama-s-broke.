import { describe, expect, it } from 'vitest';
import { createPrng } from './prng';
import { COUNTDOWN_TICKS, SimulationWorld } from './SimulationWorld';
import {
  createTrack,
  LIVING_ROOM_TRACK,
  locateOnTrack,
  offsetFromCentre,
} from './track';
import type { CarSnapshot, WorldSnapshot } from './types';

const track = createTrack(LIVING_ROOM_TRACK);
const sprint = createTrack({ ...LIVING_ROOM_TRACK, laps: 1 });
const FULL_THROTTLE = { throttle: 1, steer: 0, drift: false };
const IDLE = { throttle: 0, steer: 0, drift: false };

async function withWorld(
  run: (world: SimulationWorld) => void,
  carIds = ['solo'],
  onTrack = track,
): Promise<void> {
  const world = await SimulationWorld.create(onTrack, carIds);
  try {
    run(world);
  } finally {
    world.dispose();
  }
}

function skipCountdown(world: SimulationWorld): WorldSnapshot {
  let latest = world.getSnapshot();
  const inputs = latest.cars.map(() => IDLE);
  while (latest.race.countdownTicks > 0) {
    latest = world.step(inputs);
  }
  return latest;
}

/** Flat-out driver that aims at a point ahead and drifts through sharp bends. */
function autopilot(car: CarSnapshot, lane = 0) {
  const { x, z } = car.position;
  const { segment } = locateOnTrack(track, x, z);
  const ahead = track.samples[(segment + 5) % track.samples.length];
  const target = offsetFromCentre(ahead, lane);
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
        latest = world.step([FULL_THROTTLE]);
      }
      expect(latest.race).toMatchObject({ countdownTicks: 0, timeMs: 0 });
      expect(latest.cars[0].progress).toBeCloseTo(initial.cars[0].progress, 3);

      latest = world.step([FULL_THROTTLE]);
      expect(latest.race.timeMs).toBeGreaterThan(0);
      expect(latest.cars[0].speed).toBeGreaterThan(0);
    });
  });

  it('accelerates along the track when throttle is held', async () => {
    await withWorld((world) => {
      const initial = skipCountdown(world);
      let latest = initial;
      for (let i = 0; i < 60; i += 1) {
        latest = world.step([FULL_THROTTLE]);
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
        latest = world.step([{ throttle: 1, steer: 1, drift: false }]);
      }
      expect(latest.cars[0].yaw).toBeLessThan(initial.cars[0].yaw - 0.3);
    });
  });

  it('counts no more laps once the race is over', async () => {
    await withWorld((world) => {
      let latest = skipCountdown(world);
      while (
        latest.cars[0].lapTimesMs.length < track.laps &&
        latest.race.timeMs < 120_000
      ) {
        latest = world.step([autopilot(latest.cars[0])]);
      }

      const { lapTimesMs, progress } = latest.cars[0];
      expect(lapTimesMs).toHaveLength(track.laps);
      for (const lapMs of lapTimesMs) {
        expect(lapMs).toBeGreaterThan(15_000);
        expect(lapMs).toBeLessThan(25_000);
      }

      while (latest.cars[0].progress < progress + track.length) {
        latest = world.step([autopilot(latest.cars[0])]);
      }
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
            const { x, z } = world.step([input]).cars[0].position;
            const { lateral } = locateOnTrack(track, x, z);
            expect(Math.abs(lateral)).toBeLessThan(track.roadHalfWidth);
          }
        }
      });
    }
  });

  it('reports hits into the wall, but not free driving', async () => {
    await withWorld((world) => {
      skipCountdown(world);
      for (let i = 0; i < 90; i += 1) {
        expect(world.step([FULL_THROTTLE]).cars[0].impact).toBe(0);
      }
      const intoTheWall = { ...FULL_THROTTLE, steer: 0.4 };
      const impacts = Array.from(
        { length: 60 },
        () => world.step([intoTheWall]).cars[0].impact,
      );
      expect(Math.max(...impacts)).toBeGreaterThan(10);
      // Leaning on the wall afterwards is a contact, but not another crash
      expect(impacts[59]).toBeGreaterThan(0);
      expect(impacts[59]).toBeLessThan(2);
    });
  });

  it('replays the same race after a restart', async () => {
    let world = await SimulationWorld.create(track, ['solo'], 7);
    const race = (): WorldSnapshot => {
      let latest = skipCountdown(world);
      for (let i = 0; i < 600; i += 1) {
        latest = world.step([autopilot(latest.cars[0])]);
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

describe('SimulationWorld with more cars', () => {
  const placesOf = ({ cars }: WorldSnapshot) => cars.map(({ place }) => place);
  const distance = (a: CarSnapshot, b: CarSnapshot) =>
    Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);

  it('lines them up on the road, the first one in front', async () => {
    await withWorld(
      (world) => {
        const { cars } = world.getSnapshot();
        expect(cars.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd']);
        expect(cars.map(({ place }) => place)).toEqual([1, 2, 3, 4]);
        cars.forEach((car, i) => {
          expect(car.progress).toBeLessThan(0);
          expect(Math.abs(car.lateral)).toBeLessThan(track.roadHalfWidth - 1);
          for (const other of cars.slice(i + 1)) {
            expect(distance(car, other)).toBeGreaterThan(4);
          }
        });
      },
      ['a', 'b', 'c', 'd'],
    );
  });

  it('lets a car push another one but not drive through it', async () => {
    await withWorld(
      (world) => {
        let latest = skipCountdown(world);
        let topSpeed = 0;
        for (let i = 0; i < 120; i += 1) {
          latest = world.step([IDLE, IDLE, FULL_THROTTLE]);
          topSpeed = Math.max(topSpeed, latest.cars[0].speed);
          expect(distance(latest.cars[0], latest.cars[2])).toBeGreaterThan(2);
        }
        expect(topSpeed).toBeGreaterThan(5);
        expect(latest.cars[1].speed).toBeLessThan(0.1);
      },
      ['pushed', 'bystander', 'pusher'],
    );
  });

  it('reports a bump to both cars in the same tick', async () => {
    await withWorld(
      (world) => {
        skipCountdown(world);
        let latest = world.step([IDLE, IDLE, FULL_THROTTLE]);
        while (latest.cars[2].impact === 0 && latest.race.timeMs < 5000) {
          latest = world.step([IDLE, IDLE, FULL_THROTTLE]);
        }
        const [hit, bystander, culprit] = latest.cars;
        expect(culprit.impact).toBeGreaterThan(2);
        expect(hit.impact).toBeCloseTo(culprit.impact, 0);
        expect(bystander.impact).toBe(0);
      },
      ['hit', 'bystander', 'culprit'],
    );
  });

  it('keeps the finishing order even when the winner stops', async () => {
    const hasFinished = ({ lapTimesMs }: CarSnapshot) =>
      lapTimesMs.length === sprint.laps;
    await withWorld(
      (world) => {
        let latest = skipCountdown(world);
        while (latest.race.timeMs < 60_000) {
          const [quick, slow] = latest.cars;
          if (hasFinished(slow) && slow.progress > quick.progress + 5) break;
          latest = world.step([
            hasFinished(quick) ? IDLE : autopilot(quick, -2.5),
            { ...autopilot(slow, 2.5), throttle: slow.speed < 20 ? 1 : 0 },
          ]);
        }

        const [quick, slow] = latest.cars;
        expect(quick.speed).toBeLessThan(0.5);
        expect(slow.progress).toBeGreaterThan(quick.progress);
        expect(placesOf(latest)).toEqual([1, 2]);
      },
      ['quick', 'slow'],
      sprint,
    );
  });
});
