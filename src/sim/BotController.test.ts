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
  it('catches up to a fast rival', async () => {
    const { cars } = await race(
      [createBot(RIVAL, 27, -2), createBot(BOT, 24, 2)],
      ({ cars: [rival] }) => rival.lapTimesMs.length === track.laps,
    );
    expect(cars[RIVAL].lapTimesMs).toHaveLength(track.laps);
    const gap = Math.abs(cars[BOT].progress - cars[RIVAL].progress);
    expect(gap).toBeLessThan(50);
  });

  it('drives right on without waiting for a slow rival', async () => {
    const { cars } = await race(
      [createBot(RIVAL, 14, -2), createBot(BOT, 24, 2)],
      ({ cars: [, bot] }) => bot.lapTimesMs.length === track.laps,
    );
    expect(cars[BOT].lapTimesMs).toHaveLength(track.laps);
    expect(cars[BOT].progress - cars[RIVAL].progress).toBeGreaterThan(100);
  });

  it('chases whichever human rival is leading', async () => {
    const world = await SimulationWorld.create(track, ['p1', 'p2', 'bot']);
    try {
      const bot = new BotController(track, { pace: 24, lane: 0 }, 5, 2, [0, 1]);
      let latest = world.getSnapshot();
      const driveP1 = createBot(0, 14, -2);
      const driveP2 = createBot(1, 27, 2);
      while (
        latest.cars[1].lapTimesMs.length < track.laps &&
        latest.race.timeMs < 60_000
      ) {
        const snapshot = latest;
        latest = world.step([
          driveP1(snapshot),
          driveP2(snapshot),
          bot.drive(snapshot),
        ]);
      }
      expect(latest.cars[1].lapTimesMs).toHaveLength(track.laps);
      const gapToLeader = Math.abs(
        latest.cars[2].progress - latest.cars[1].progress,
      );
      expect(gapToLeader).toBeLessThan(50);
      expect(latest.cars[2].progress - latest.cars[0].progress).toBeGreaterThan(
        100,
      );
    } finally {
      world.dispose();
    }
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

  it('an aggressive bot shoves into a nearby moving rival', async () => {
    const world = await SimulationWorld.create(track, ['rival', 'bot']);
    let maxRivalImpact = 0;
    try {
      const rival = new BotController(
        track,
        { pace: 24, lane: 0 },
        1,
        RIVAL,
        RIVAL,
      );
      const bot = new BotController(
        track,
        { pace: 25, lane: 0, aggression: 1 },
        5,
        BOT,
        RIVAL,
      );
      let latest = world.getSnapshot();
      while (
        latest.cars[RIVAL].lapTimesMs.length < track.laps &&
        latest.race.timeMs < 60_000
      ) {
        const snapshot = latest;
        latest = world.step([rival.drive(snapshot), bot.drive(snapshot)]);
        maxRivalImpact = Math.max(maxRivalImpact, latest.cars[RIVAL].impact);
      }
      expect(latest.cars[RIVAL].lapTimesMs).toHaveLength(track.laps);
      expect(maxRivalImpact).toBeGreaterThan(2);
    } finally {
      world.dispose();
    }
  });

  it('a clumsy bot makes mistakes while still finishing the lap', async () => {
    const runSolo = async (clumsiness: number) => {
      const world = await SimulationWorld.create(track, ['bot']);
      let maxImpact = 0;
      try {
        const bot = new BotController(
          track,
          { pace: 26, lane: 0, aggression: 0, clumsiness },
          7,
          0,
          0,
        );
        let latest = world.getSnapshot();
        while (
          latest.cars[0].lapTimesMs.length < track.laps &&
          latest.race.timeMs < 60_000
        ) {
          latest = world.step([bot.drive(latest)]);
          maxImpact = Math.max(maxImpact, latest.cars[0].impact);
        }
        return {
          lapMs: latest.cars[0].lapTimesMs[0],
          maxImpact,
        };
      } finally {
        world.dispose();
      }
    };

    const clean = await runSolo(0);
    const clumsy = await runSolo(0.95);
    expect(clumsy.lapMs).toBeGreaterThan(0);
    expect(clumsy.maxImpact).toBeGreaterThan(0.5);
    expect(clumsy.lapMs).toBeGreaterThan(clean.lapMs);
  });
});
