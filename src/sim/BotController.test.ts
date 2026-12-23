import { describe, expect, it } from 'vitest';
import { BotController } from './BotController';
import { SimulationWorld } from './SimulationWorld';
import { createTrack } from './track';
import { LIVING_ROOM_TRACK } from './tracks';
import type { CarInput, WorldSnapshot } from './types';

const track = createTrack({ ...LIVING_ROOM_TRACK, laps: 1 });
const IDLE: CarInput = { throttle: 0, steer: 0, drift: false };
const RIVAL = 0;
const BOT = 1;

type Driver = (snapshot: WorldSnapshot) => CarInput;

/** Drives the rival and the bot until the callback has seen enough. */
async function race(
  drivers: readonly [rival: Driver, bot: Driver],
  isOver: (snapshot: WorldSnapshot) => boolean,
): Promise<WorldSnapshot> {
  const world = await SimulationWorld.create(track, ['rival', 'bot']);
  try {
    let latest = world.getSnapshot();
    while (!isOver(latest) && latest.race.timeMs < 60_000) {
      const snapshot = latest;
      latest = world.step(drivers.map((drive) => drive(snapshot)));
    }
    return latest;
  } finally {
    world.dispose();
  }
}

function createBot(index: number, pace: number, lane = 0): Driver {
  const bot = new BotController(track, { pace, lane }, 5, index, RIVAL);
  return (snapshot) => bot.drive(snapshot);
}

describe('BotController', () => {
  it.each([14, 27])('stays near a rival who drives %i m/s', async (pace) => {
    const { cars } = await race(
      [createBot(RIVAL, pace, -2), createBot(BOT, 21, 2)],
      ({ cars: [rival] }) => rival.lapTimesMs.length === track.laps,
    );
    expect(cars[RIVAL].lapTimesMs).toHaveLength(track.laps);
    const gap = Math.abs(cars[BOT].progress - cars[RIVAL].progress);
    expect(gap).toBeLessThan(50);
  });

  it('drives around a car that has stopped in its lane', async () => {
    const lane = -2.3;
    const drive = createBot(BOT, 23, lane);
    let parkedAt = 0;
    const { cars } = await race(
      [
        ({ race: { timeMs } }) => ({
          ...IDLE,
          throttle: timeMs < 1000 ? 1 : 0,
        }),
        (snapshot) => {
          if (snapshot.race.timeMs > 5000) return drive(snapshot);
          parkedAt = snapshot.cars[RIVAL].progress;
          return IDLE;
        },
      ],
      ({ cars: [, bot] }) => bot.progress > parkedAt + 15,
    );
    expect(cars[RIVAL].lateral).toBeCloseTo(lane, 1);
    expect(cars[BOT].progress).toBeGreaterThan(parkedAt + 15);
    // Nobody has pushed it away
    expect(cars[RIVAL].progress).toBeCloseTo(parkedAt, 1);
  });

  it('gets going again after it has ended up nose against a wall', async () => {
    const drive = createBot(BOT, 23);
    let crashedAt = Number.POSITIVE_INFINITY;
    const { cars, race: result } = await race(
      [
        () => IDLE,
        (snapshot) => {
          const { race: now, cars: all } = snapshot;
          const bot = all[BOT];
          if (now.timeMs > 2000 && bot.speed < 1) {
            crashedAt = Math.min(crashedAt, now.timeMs);
          }
          return now.timeMs > crashedAt
            ? drive(snapshot)
            : { throttle: 1, steer: -1, drift: false };
        },
      ],
      ({ cars: all }) => all[BOT].progress > 60,
    );
    expect(crashedAt).toBeLessThan(10_000);
    expect(cars[BOT].progress).toBeGreaterThan(60);
    expect(result.timeMs - crashedAt).toBeLessThan(10_000);
  });
});
