import { describe, expect, it } from 'vitest';
import { BotController } from '../sim/BotController';
import { lineUpRacers } from '../sim/racers';
import { createTrack } from '../sim/track';
import { LIVING_ROOM_TRACK, TRACKS } from '../sim/tracks';
import {
  type CarSnapshot,
  type InputCommand,
  PLAYER_CAR_ID,
  type WorldSnapshot,
} from '../sim/types';
import { LocalSession } from './LocalSession';

const track = createTrack({ ...LIVING_ROOM_TRACK, laps: 1 });
const TOY_RACERS = lineUpRacers('tin-car');
const PLAYER = TOY_RACERS.findIndex(({ id }) => id === PLAYER_CAR_ID);
const BLIND_DRIVER: InputCommand = {
  tick: 0,
  throttle: 1,
  steer: 0.2,
  drift: false,
  useItem: false,
};

async function withSession(
  run: (session: LocalSession) => void,
  seed = 1,
  onTrack = track,
): Promise<void> {
  const session = new LocalSession(onTrack, TOY_RACERS, seed);
  await session.init();
  try {
    run(session);
  } finally {
    session.dispose();
  }
}

function play(session: LocalSession, ticks: number): WorldSnapshot {
  for (let i = 0; i < ticks; i += 1) {
    session.step(BLIND_DRIVER);
  }
  return session.getCurrentSnapshot();
}

describe('LocalSession', () => {
  it.each(TRACKS)(
    'brings all bots to the finish of $name',
    async (definition) => {
      const lap = createTrack({ ...definition, laps: 1 });
      const isRacing = ({ lapTimesMs }: CarSnapshot, i: number) =>
        i !== PLAYER && lapTimesMs.length === 0;
      for (const seed of [1, 40]) {
        await withSession(
          (session) => {
            while (session.getTick() < 60 * 60) {
              if (!play(session, 60).cars.some(isRacing)) break;
            }
            expect(session.getCurrentSnapshot().cars.some(isRacing)).toBe(
              false,
            );
          },
          seed,
          lap,
        );
      }
    },
  );

  it('replays the same race for the same seed and inputs', async () => {
    const results: WorldSnapshot[] = [];
    for (let i = 0; i < 2; i += 1) {
      await withSession((session) => results.push(play(session, 900)));
    }
    expect(results[1]).toEqual(results[0]);
  });

  it('drives the car on for a player who has finished', async () => {
    await withSession((session) => {
      const skill = { pace: 26, lane: 0 };
      const player = new BotController(track, skill, 1, PLAYER, PLAYER);
      let latest = session.getCurrentSnapshot();
      while (latest.cars[PLAYER].lapTimesMs.length === 0) {
        latest = session.step({ ...BLIND_DRIVER, ...player.drive(latest) });
      }

      const { progress } = latest.cars[PLAYER];
      const later = play(session, 300);
      expect(later.cars[PLAYER].progress).toBeGreaterThan(progress + 70);
    });
  });

  it('gives the bots another race after a restart', async () => {
    await withSession((session) => {
      const first = play(session, 900);
      session.restart();
      expect(session.getTick()).toBe(0);
      expect(play(session, 900).cars[0].position).not.toEqual(
        first.cars[0].position,
      );
    });
  });
});
