import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_KEY_BINDINGS } from '../input/keyBindings';
import {
  exportSaveCode,
  importSaveCode,
  loadSave,
  type SaveData,
  writeSave,
} from './saveStorage';

const NOTHING: SaveData = { version: 2, bestLapsMs: {}, muted: false };
const SAVE: SaveData = {
  version: 2,
  bestLapsMs: { snack: 15_000, aquarium: 17_500 },
  muted: true,
  toy: 'duck',
  toy2: 'robot',
  trackId: 'aquarium',
  playerCount: 2,
  keyBindings: DEFAULT_KEY_BINDINGS,
  money: 195,
  upgrades: { sturdy: 2, spring: 1, wheels: 0 },
};

describe('saved game', () => {
  let stored: string | null;

  beforeEach(() => {
    stored = null;
    vi.stubGlobal('window', {
      atob,
      btoa,
      localStorage: {
        getItem: () => stored,
        setItem: (_key: string, value: string) => {
          stored = value;
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('comes back as it was written', () => {
    expect(loadSave()).toEqual(NOTHING);
    writeSave(SAVE);
    expect(loadSave()).toEqual(SAVE);
  });

  it('keeps the record from the time of the only track', () => {
    stored = JSON.stringify({ version: 1, bestLapMs: 20_312, muted: true });
    expect(loadSave()).toEqual({
      version: 2,
      bestLapsMs: { 'living-room': 20_312 },
      muted: true,
    });
    stored = JSON.stringify({ version: 1, bestLapMs: null, muted: false });
    expect(loadSave()).toEqual(NOTHING);
  });

  it.each([
    'nonsense',
    'null',
    '[]',
    '{"version":7,"bestLapsMs":{"snack":1}}',
    '{"version":2,"bestLapsMs":null}',
    '{"version":2,"bestLapsMs":{"snack":"fast"}}',
    '{"version":2,"toy":8,"trackId":{}}',
  ])('survives a damaged save: %s', (damaged) => {
    stored = damaged;
    expect(loadSave()).toEqual(NOTHING);
  });

  it('ignores malformed keyBindings while keeping the rest of the save', () => {
    stored = JSON.stringify({
      version: 2,
      bestLapsMs: { snack: 15_000 },
      muted: false,
      playerCount: 3,
      keyBindings: [{ gas: 'KeyW' }],
    });
    expect(loadSave()).toEqual({
      version: 2,
      bestLapsMs: { snack: 15_000 },
      muted: false,
    });
  });

  it('travels to another device as a code', () => {
    const code = exportSaveCode(SAVE);
    expect(importSaveCode(` ${code}\n`)).toEqual(SAVE);
    expect(loadSave()).toEqual(SAVE);

    expect(importSaveCode('nonsense')).toBeNull();
    expect(loadSave()).toEqual(SAVE);
  });
});
