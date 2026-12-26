import { describe, expect, it } from 'vitest';
import { lineUpRacers, TOYS } from './racers';
import { PLAYER_CAR_ID, SECOND_PLAYER_CAR_ID } from './types';

describe('lineUpRacers', () => {
  it.each(TOYS)('puts the player with the $kind at the back', ({ kind }) => {
    const racers = lineUpRacers(kind);
    expect(racers.at(-1)).toMatchObject({ id: PLAYER_CAR_ID, toy: kind });
    expect(racers.map(({ toy }) => toy).sort()).toEqual(
      TOYS.map((toy) => toy.kind).sort(),
    );
  });

  it('gives the player the same opponents whatever the toy', () => {
    const [first, ...others] = TOYS.map(({ kind }) =>
      lineUpRacers(kind).map(({ id, bot }) => ({ id, bot })),
    );
    for (const other of others) {
      expect(other).toEqual(first);
    }
    expect(first.filter(({ bot }) => bot)).toHaveLength(TOYS.length - 1);
  });

  it('lines up two human players and two bots with distinct toys', () => {
    const racers = lineUpRacers('tin-car', 'duck');
    expect(racers.map(({ id }) => id)).toEqual([
      'bot-1',
      'bot-2',
      PLAYER_CAR_ID,
      SECOND_PLAYER_CAR_ID,
    ]);
    expect(racers.at(-2)).toMatchObject({ id: PLAYER_CAR_ID, toy: 'tin-car' });
    expect(racers.at(-1)).toMatchObject({
      id: SECOND_PLAYER_CAR_ID,
      toy: 'duck',
    });
    expect(racers.filter(({ bot }) => bot)).toHaveLength(TOYS.length - 2);
    expect(racers.map(({ toy }) => toy).sort()).toEqual(
      TOYS.map((toy) => toy.kind).sort(),
    );
  });

  it('picks a fallback toy when both players request the same toy', () => {
    const racers = lineUpRacers('duck', 'duck');
    const p1 = racers.find(({ id }) => id === PLAYER_CAR_ID);
    const p2 = racers.find(({ id }) => id === SECOND_PLAYER_CAR_ID);
    expect(p1?.toy).toBe('duck');
    expect(p2?.toy).not.toBe('duck');
    expect(new Set(racers.map(({ toy }) => toy)).size).toBe(TOYS.length);
  });
});
