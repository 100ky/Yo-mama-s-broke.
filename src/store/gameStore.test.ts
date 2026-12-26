import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_KEY_BINDINGS } from '../input/keyBindings';
import { AQUARIUM_TRACK, SNACK_TRACK, TRACKS } from '../sim/tracks';
import {
  getBestLapMs,
  getPlayerToy,
  getSecondPlayerToy,
  useGameStore,
} from './gameStore';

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

describe('two-player mode and keybindings', () => {
  beforeEach(() => {
    store().setPlayerCount(1);
    store().pickToy('tin-car');
    store().pickSecondToy('duck');
    store().resetKeyBindings();
    useGameStore.setState({ track: SNACK_TRACK, bestLapsMs: {} });
  });

  it('swaps toys when picking the other player toy and persists mode', () => {
    store().setPlayerCount(2);
    expect(store().playerCount).toBe(2);
    expect(getPlayerToy(store())).toBe('tin-car');
    expect(getSecondPlayerToy(store())).toBe('duck');
    expect(store().racers).toHaveLength(4);

    store().pickToy('duck');
    expect(getPlayerToy(store())).toBe('duck');
    expect(getSecondPlayerToy(store())).toBe('tin-car');

    store().pickSecondToy('duck');
    expect(getPlayerToy(store())).toBe('tin-car');
    expect(getSecondPlayerToy(store())).toBe('duck');
  });

  it('updates and resets keybindings cleanly', () => {
    store().bindControlKey(1, 'drift', 'KeyB');
    expect(store().keyBindings[0].drift).toBe('KeyB');
    store().resetKeyBindings();
    expect(store().keyBindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('tracks laps and records for both players', () => {
    store().setPlayerCount(2);
    store().startRace();
    store().completeLap(18_000, 1);
    store().completeLap(17_200, 2);
    expect(store().lapTimesMs).toEqual([18_000]);
    expect(store().p2LapTimesMs).toEqual([17_200]);
    expect(store().p2LastLapDeltaMs).toBe(-800);
    expect(getBestLapMs(store())).toBe(17_200);
    expect(store().isNewRecord).toBe(true);
  });
});

describe('poverty economy and garage upgrades', () => {
  beforeEach(() => {
    store().resetProgress();
    store().setPlayerCount(1);
    store().startRace();
  });

  it('pays prize money once per race even as bots finish later', () => {
    expect(store().money).toBe(0);
    store().finishRace([
      { id: 'player', totalMs: 45_000 },
      { id: 'bot-1', totalMs: null },
    ]);
    expect(store().money).toBe(120);
    expect(store().lastPayout).toBe(120);

    // Second call when bot finishes must NOT double-pay
    store().finishRace([
      { id: 'player', totalMs: 45_000 },
      { id: 'bot-1', totalMs: 47_000 },
    ]);
    expect(store().money).toBe(120);
  });

  it('buys upgrades when affordable and resets back to broke', () => {
    expect(store().buyUpgrade('sturdy')).toBe(false);
    useGameStore.setState({ money: 100 });
    expect(store().buyUpgrade('sturdy')).toBe(true);
    expect(store().money).toBe(40);
    expect(store().upgrades).toEqual({ sturdy: 1, spring: 0, wheels: 0 });
    expect(store().buyUpgrade('sturdy')).toBe(false);

    store().resetProgress();
    expect(store().money).toBe(0);
    expect(store().upgrades).toEqual({ sturdy: 0, spring: 0, wheels: 0 });
  });
});
