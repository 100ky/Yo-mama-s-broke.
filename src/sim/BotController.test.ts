import { describe, expect, it } from 'vitest';
import { BotController } from './BotController';
import { SimulationWorld } from './SimulationWorld';
import { createTrack, LIVING_ROOM_TRACK } from './track';
import type { CarInput, WorldSnapshot } from './types';

const track = createTrack(LIVING_ROOM_TRACK);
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
    while (!isOver(latest) && latest.race.timeMs < 180_000) {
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
  it.each([14, 24])('stays near a rival who drives %i m/s', async (pace) => {
    const { cars, race: result } = await race(
      [createBot(RIVAL, pace, -2), createBot(BOT, 23, 2)],
      ({ cars: [rival] }) => rival.lapTimesMs.length === track.laps,
    );
    expect(cars[RIVAL].lapTimesMs).toHaveLength(result.totalLaps);
    expect(Math.abs(cars[BOT].progress - cars[RIVAL].progress)).toBeLessThan(
      60,
    );
  });

  it('drives around a car that is parked in its lane', async () => {
    let slowest = Number.POSITIVE_INFINITY;
    const { cars } = await race(
      [() => IDLE, createBot(BOT, 23, -2.3)],
      ({ race: { timeMs }, cars: [rival, bot] }) => {
        if (timeMs > 1000) slowest = Math.min(slowest, bot.speed);
        return bot.progress > rival.progress + 15;
      },
    );
    expect(cars[BOT].progress).toBeGreaterThan(cars[RIVAL].progress + 15);
    expect(cars[RIVAL].speed).toBeLessThan(0.1);
    expect(slowest).toBeGreaterThan(5);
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
            : { throttle: now.timeMs > 500 ? 0.3 : 1, steer: 1, drift: false };
        },
      ],
      ({ cars: all }) => all[BOT].progress > 60,
    );
    expect(crashedAt).toBeLessThan(10_000);
    expect(cars[BOT].progress).toBeGreaterThan(60);
    expect(result.timeMs - crashedAt).toBeLessThan(10_000);
  });
});
