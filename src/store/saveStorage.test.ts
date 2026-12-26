import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  trackId: 'aquarium',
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

  it('travels to another device as a code', () => {
    const code = exportSaveCode(SAVE);
    expect(importSaveCode(` ${code}\n`)).toEqual(SAVE);
    expect(loadSave()).toEqual(SAVE);

    expect(importSaveCode('nonsense')).toBeNull();
    expect(loadSave()).toEqual(SAVE);
  });
});
