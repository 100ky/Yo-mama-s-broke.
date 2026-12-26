import {
  type PlayerKeyBindings,
  sanitizeKeyBindings,
} from '../input/keyBindings';
import { LIVING_ROOM_TRACK } from '../sim/tracks';
import { sanitizeUpgrades, type UpgradeLevels } from '../sim/upgrades';

const SAVE_KEY = 'yo-mamas-broke-save-v1';

export interface SaveData {
  version: 2;
  /** Best laps by the id of the track [ms]. */
  bestLapsMs: Readonly<Record<string, number>>;
  muted: boolean;
  /** The last pick in the menu, missing until there is one. */
  toy?: string;
  toy2?: string;
  trackId?: string;
  playerCount?: 1 | 2;
  keyBindings?: PlayerKeyBindings;
  money?: number;
  upgrades?: UpgradeLevels;
}

/** Anything can be missing or damaged. */
interface StoredSave {
  version?: unknown;
  /** Version 1 was saved when there was only the living room. */
  bestLapMs?: unknown;
  bestLapsMs?: Record<string, unknown>;
  muted?: unknown;
  toy?: unknown;
  toy2?: unknown;
  trackId?: unknown;
  playerCount?: unknown;
  keyBindings?: unknown;
  money?: unknown;
  upgrades?: unknown;
}

const asText = (value: unknown) =>
  typeof value === 'string' ? value : undefined;

function readSave(json: string): SaveData | null {
  const {
    version,
    bestLapMs,
    bestLapsMs,
    muted,
    toy,
    toy2,
    trackId,
    playerCount,
    keyBindings,
    money,
    upgrades,
  }: StoredSave = JSON.parse(json);
  if (version !== 1 && version !== 2) return null;

  const records: Record<string, number> = {};
  const stored = { [LIVING_ROOM_TRACK.id]: bestLapMs, ...bestLapsMs };
  for (const [id, lapMs] of Object.entries(stored)) {
    if (typeof lapMs === 'number') records[id] = lapMs;
  }
  const save: SaveData = {
    version: 2,
    bestLapsMs: records,
    muted: Boolean(muted),
    toy: asText(toy),
    trackId: asText(trackId),
  };
  const savedToy2 = asText(toy2);
  if (savedToy2 !== undefined) save.toy2 = savedToy2;
  if (playerCount === 1 || playerCount === 2) save.playerCount = playerCount;
  const savedBindings = sanitizeKeyBindings(keyBindings);
  if (savedBindings !== undefined) save.keyBindings = savedBindings;
  if (typeof money === 'number' && Number.isFinite(money) && money >= 0) {
    save.money = Math.floor(money);
  }
  const savedUpgrades = sanitizeUpgrades(upgrades);
  if (savedUpgrades !== undefined) save.upgrades = savedUpgrades;
  return save;
}

/** Ask browser to protect client storage from eviction (mitigates iOS Safari ITP 7-day purge). */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function loadSave(): SaveData {
  let save: SaveData | null = null;
  try {
    save = readSave(window.localStorage.getItem(SAVE_KEY) ?? '{}');
  } catch {
    // A blocked storage or a damaged save are the same as none
  }
  return save ?? { version: 2, bestLapsMs: {}, muted: false };
}

export function writeSave(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota or privacy mode errors
  }
}

export function exportSaveCode(data: SaveData): string {
  return window.btoa(JSON.stringify(data));
}

export function importSaveCode(code: string): SaveData | null {
  try {
    const save = readSave(window.atob(code.trim()));
    if (save) writeSave(save);
    return save;
  } catch {
    return null;
  }
}
