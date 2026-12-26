import { describe, expect, it } from 'vitest';
import { BotController } from './BotController';
import {
  appendMakeWayPiece,
  buildMakeWayTrack,
  MAX_MAKE_WAY_PIECES,
  scoreMakeWayRound,
  TRACK_PIECES,
  type TrackPieceId,
} from './makeWay';
import { SimulationWorld } from './SimulationWorld';
import { createTrack } from './track';

function verifyTrackInvariants(pieces: readonly TrackPieceId[], round = 1) {
  const definition = buildMakeWayTrack(pieces, round);
  const track = createTrack(definition);
  const { samples, spacing, roadHalfWidth } = track;
  const gap = (i: number, j: number) =>
    Math.hypot(samples[i].x - samples[j].x, samples[i].z - samples[j].z);

  for (let i = 0; i < samples.length; i += 1) {
    const step = gap(i, (i + 1) % samples.length);
    expect(step).toBeLessThanOrEqual(spacing + 1e-9);
    expect(step).toBeGreaterThan(spacing * 0.97);
    expect(
      Math.abs(samples[(i + 1) % samples.length].y - samples[i].y) / spacing,
    ).toBeLessThan(0.6);
  }

  for (let i = 0; i < samples.length; i += 1) {
    for (let j = i + 1; j < samples.length; j += 1) {
      const along = Math.min(j - i, samples.length - (j - i)) * spacing;
      if (along < Math.PI * 2 * roadHalfWidth) continue;
      if (Math.abs(samples[i].y - samples[j].y) > 8) continue;
      expect(gap(i, j)).toBeGreaterThan(2 * (roadHalfWidth + 1));
    }
  }

  const grid = samples.filter((_, i) => {
    const distance = i * spacing;
    return distance < 5 || distance > track.length - 20;
  });
  for (const { curvature, y, hasRoad, hasWalls } of grid) {
    expect(curvature).toBe(0);
    expect(Math.abs(y - samples[0].y)).toBeLessThan(0.5);
    expect(hasRoad).toBe(true);
    expect(hasWalls).toBe(true);
  }

  const jumps = definition.corners.filter(({ jump }) => jump);
  const edges = samples.filter(
    (sample, i) => sample.hasRoad && !samples[(i + 1) % samples.length].hasRoad,
  );
  expect(edges).toHaveLength(jumps.length);
  const jumpSamples = samples.filter(({ hasRoad }) => !hasRoad).length;
  expect(jumpSamples * spacing).toBeLessThanOrEqual(jumps.length * 20);

  return { definition, track };
}

describe('makeWay track compiler', () => {
  it('builds a valid starter circuit with zero pieces', () => {
    verifyTrackInvariants([]);
  });

  it.each(TRACK_PIECES.map(({ id }) => id))(
    'builds valid geometry for piece %s',
    (id) => {
      const { track } = verifyTrackInvariants([id]);
      if (id === 'open-bridge' || id === 'sky-bend') {
        expect(track.samples.some((s) => s.hasRoad && !s.hasWalls)).toBe(true);
      }
      if (id === 'turbo-straight' || id === 'camel-hills') {
        expect(track.boostPads.length).toBeGreaterThan(0);
      }
    },
  );

  it('combines 8 pieces without overlap or steep slopes', () => {
    const full: TrackPieceId[] = [
      'turbo-straight',
      'chicane',
      'jump-ramp',
      'open-bridge',
      'camel-hills',
      'hairpin',
      'sky-bend',
      'turbo-straight',
    ];
    const { track } = verifyTrackInvariants(full, 8);
    expect(track.samples.some((s) => s.hasRoad && !s.hasWalls)).toBe(true);
    expect(track.samples.some((s) => !s.hasRoad)).toBe(true);
    expect(track.boostPads.length).toBeGreaterThanOrEqual(2);
  });

  it('caps piece history at MAX_MAKE_WAY_PIECES', () => {
    let list: readonly TrackPieceId[] = [];
    for (let i = 0; i < MAX_MAKE_WAY_PIECES + 2; i += 1) {
      list = appendMakeWayPiece(list, TRACK_PIECES[i % TRACK_PIECES.length].id);
    }
    expect(list).toHaveLength(MAX_MAKE_WAY_PIECES);
    expect(list[0]).toBe(TRACK_PIECES[2].id);
  });

  it('lets bots complete a 1-lap race with jump ramp and open bridge', async () => {
    const track = createTrack(
      buildMakeWayTrack(
        ['turbo-straight', 'open-bridge', 'jump-ramp', 'chicane'],
        4,
      ),
    );
    const ids = ['a', 'b'];
    const world = await SimulationWorld.create(track, ids, 3);
    try {
      const bots = ids.map(
        (_, i) =>
          new BotController(
            track,
            { pace: 26, lane: i === 0 ? -1.4 : 1.4 },
            i + 1,
            i,
            1 - i,
          ),
      );
      let snap = world.getSnapshot();
      for (
        let i = 0;
        i < 60 * 50 && snap.cars.some((c) => c.lapTimesMs.length < 1);
        i += 1
      ) {
        snap = world.step(bots.map((bot) => bot.drive(snap)));
      }
      for (const car of snap.cars) {
        expect(car.lapTimesMs.length).toBe(1);
      }
    } finally {
      world.dispose();
    }
  });
});

describe('makeWay scoring', () => {
  it('awards place, checkpoint, and no-fall bonuses and detects winner', () => {
    const result = scoreMakeWayRound(
      [
        { id: 'p1', totalMs: 12000 },
        { id: 'b1', totalMs: 12500 },
        { id: 'b2', totalMs: 13000 },
        { id: 'b3', totalMs: 14000 },
      ],
      { p1: 10, b1: 8, b2: 6, b3: 4 },
      { checkpointLeaderId: 'p1', rescuedCarIds: ['b2'] },
      15,
    );
    expect(result.breakdown[0]).toMatchObject({
      id: 'p1',
      place: 1,
      placePoints: 4,
      checkpointBonus: 1,
      noFallBonus: 1,
      roundTotal: 6,
      prevScore: 10,
      newScore: 16,
    });
    expect(result.breakdown[2].noFallBonus).toBe(0);
    expect(result.winnerId).toBe('p1');
    expect(result.isTieBreak).toBe(false);
  });

  it('triggers tie-break when top racers tie at or above target score', () => {
    const result = scoreMakeWayRound(
      [
        { id: 'p1', totalMs: 12000 },
        { id: 'b1', totalMs: 12500 },
        { id: 'b2', totalMs: 13000 },
        { id: 'b3', totalMs: 14000 },
      ],
      { p1: 10, b1: 11, b2: 6, b3: 4 },
      { checkpointLeaderId: 'p1', rescuedCarIds: ['p1'] },
      15,
    );
    // p1: 10 + 4 + 1 + 0 = 15; b1: 11 + 3 + 0 + 1 = 15
    expect(result.scores.p1).toBe(15);
    expect(result.scores.b1).toBe(15);
    expect(result.winnerId).toBeNull();
    expect(result.isTieBreak).toBe(true);
  });
});
