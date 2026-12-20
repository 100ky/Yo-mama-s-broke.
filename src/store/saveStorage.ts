const SAVE_KEY = 'yo-mamas-broke-save-v1';

export interface SaveData {
  version: 1;
  bestLapMs: number | null;
  muted: boolean;
}

const DEFAULT_SAVE: SaveData = {
  version: 1,
  bestLapMs: null,
  muted: false,
};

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
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      version: 1,
      bestLapMs: typeof parsed.bestLapMs === 'number' ? parsed.bestLapMs : null,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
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
    const parsed = JSON.parse(window.atob(code.trim())) as Partial<SaveData>;
    if (parsed.version !== 1) return null;
    const save: SaveData = {
      version: 1,
      bestLapMs: typeof parsed.bestLapMs === 'number' ? parsed.bestLapMs : null,
      muted: Boolean(parsed.muted),
    };
    writeSave(save);
    return save;
  } catch {
    return null;
  }
}
