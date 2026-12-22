import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from './gameStore';

const store = () => useGameStore.getState();

describe('lap records', () => {
  beforeEach(() => {
    useGameStore.setState({ bestLapMs: null });
    store().startRace();
  });

  it('takes the first lap ever as the record', () => {
    store().completeLap(20_000);
    expect(store()).toMatchObject({
      bestLapMs: 20_000,
      lastLapDeltaMs: null,
      isNewRecord: true,
    });
  });

  it('measures every lap against the record it had to beat', () => {
    store().completeLap(20_000);
    store().completeLap(20_300);
    expect(store()).toMatchObject({ bestLapMs: 20_000, lastLapDeltaMs: 300 });
    store().completeLap(19_500);
    expect(store()).toMatchObject({ bestLapMs: 19_500, lastLapDeltaMs: -500 });
  });

  it('keeps the record but not the laps when a new race starts', () => {
    store().completeLap(20_000);
    const { raceId } = store();
    store().startRace();
    expect(store()).toMatchObject({
      phase: 'racing',
      raceId: raceId + 1,
      bestLapMs: 20_000,
      isNewRecord: false,
      lapTimesMs: [],
    });

    store().completeLap(20_001);
    expect(store().isNewRecord).toBe(false);
  });
});

describe('results', () => {
  it('are gone when another race starts', () => {
    store().startRace();
    useGameStore.setState({ place: 1 });
    store().finishRace([{ id: 'duck', totalMs: 60_000 }]);
    expect(store().phase).toBe('finished');
    expect(store().standings).toHaveLength(1);

    store().startRace();
    expect(store()).toMatchObject({
      phase: 'racing',
      standings: [],
      place: store().racers.length,
    });
  });
});
