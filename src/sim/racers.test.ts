import { describe, expect, it } from 'vitest';
import { lineUpRacers, TOYS } from './racers';
import { PLAYER_CAR_ID } from './types';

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
});
