import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AQUARIUM_TRACK, SNACK_TRACK, TRACKS } from '../sim/tracks';
import { getBestLapMs, getPlayerToy, useGameStore } from './gameStore';

const store = () => useGameStore.getState();

describe('lap records', () => {
  beforeEach(() => {
    useGameStore.setState({ track: SNACK_TRACK, bestLapsMs: {} });
    store().startRace();
  });

  it('takes the first lap ever as the record', () => {
    expect(getBestLapMs(store())).toBeNull();
    store().completeLap(20_000);
    expect(store()).toMatchObject({
      bestLapsMs: { snack: 20_000 },
      lastLapDeltaMs: null,
      isNewRecord: true,
    });
  });

  it('measures every lap against the record it had to beat', () => {
    store().completeLap(20_000);
    store().completeLap(20_300);
    expect(store().lastLapDeltaMs).toBe(300);
    expect(getBestLapMs(store())).toBe(20_000);
    store().completeLap(19_500);
    expect(store().lastLapDeltaMs).toBe(-500);
    expect(getBestLapMs(store())).toBe(19_500);
  });

  it('has a record of its own for every track', () => {
    store().completeLap(15_000);
    store().pickTrack(AQUARIUM_TRACK);
    store().startRace();
    expect(getBestLapMs(store())).toBeNull();

    store().completeLap(17_000);
    expect(store()).toMatchObject({
      bestLapsMs: { snack: 15_000, aquarium: 17_000 },
      lastLapDeltaMs: null,
      isNewRecord: true,
    });
  });

  it('keeps the record but not the laps when a new race starts', () => {
    store().completeLap(20_000);
    const { raceId } = store();
    store().startRace();
    expect(store()).toMatchObject({
      phase: 'racing',
      raceId: raceId + 1,
      bestLapsMs: { snack: 20_000 },
      isNewRecord: false,
      lapTimesMs: [],
    });

    store().completeLap(20_001);
    expect(store().isNewRecord).toBe(false);
  });
});

describe('picks in the menu', () => {
  /** What a freshly loaded page offers after the given save. */
  async function open(save: string | null) {
    const written: string[] = [];
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => save,
        setItem: (_key: string, value: string) => written.push(value),
      },
    });
    vi.resetModules();
    const fresh = await import('./gameStore');
    return { state: fresh.useGameStore.getState, written };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('begin with the first toy and track', async () => {
    const { state } = await open(null);
    expect(getPlayerToy(state())).toBe('tin-car');
    expect(state().track.id).toBe(TRACKS[0].id);
  });

  it('come back with the page', async () => {
    const { state, written } = await open(null);
    state().pickToy('robot');
    state().pickTrack(AQUARIUM_TRACK);
    expect(getPlayerToy(state())).toBe('robot');

    const { state: later } = await open(written.at(-1) ?? null);
    expect(getPlayerToy(later())).toBe('robot');
    expect(later().track.id).toBe(AQUARIUM_TRACK.id);
  });

  it('do without a toy or a track that is not there any more', async () => {
    const { state } = await open(
      '{"version":2,"toy":"tank","trackId":"garage"}',
    );
    expect(getPlayerToy(state())).toBe('tin-car');
    expect(state().track.id).toBe(TRACKS[0].id);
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
