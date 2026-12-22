import { create } from 'zustand';
import { LIVING_ROOM_TRACK, type TrackDefinition } from '../sim/track';
import { loadSave, writeSave } from './saveStorage';

export type GamePhase = 'menu' | 'racing' | 'paused' | 'finished';

export interface GameTelemetry {
  speedKmh: number;
  isDrifting: boolean;
  fps: number;
  /** Seconds left until GO, 0 once the race is running. */
  countdown: number;
  /** Running time of the current lap. */
  lapTimeMs: number;
  isWrongWay: boolean;
}

export interface GameStoreState extends GameTelemetry {
  phase: GamePhase;
  muted: boolean;
  /** Track the engine is built with. */
  track: TrackDefinition;
  /** Changes with every started race, which tells the engine to restart. */
  raceId: number;
  /** Laps completed in the current race. */
  lapTimesMs: readonly number[];
  /** Last lap against the record it had to beat; null if there was none. */
  lastLapDeltaMs: number | null;
  /** Saved record. */
  bestLapMs: number | null;
  /** The current race has set the record. */
  isNewRecord: boolean;
  startRace: () => void;
  togglePause: () => void;
  completeLap: (lapMs: number) => void;
  finishRace: () => void;
  returnToMenu: () => void;
  setTelemetry: (telemetry: GameTelemetry) => void;
  toggleMuted: () => void;
}

const save = loadSave();

export const useGameStore = create<GameStoreState>((set) => ({
  phase: 'menu',
  speedKmh: 0,
  isDrifting: false,
  fps: 0,
  countdown: 0,
  lapTimeMs: 0,
  isWrongWay: false,
  muted: save.muted,
  track: LIVING_ROOM_TRACK,
  raceId: 0,
  lapTimesMs: [],
  lastLapDeltaMs: null,
  bestLapMs: save.bestLapMs,
  isNewRecord: false,
  startRace: () =>
    set((state) => ({
      phase: 'racing',
      raceId: state.raceId + 1,
      speedKmh: 0,
      isDrifting: false,
      countdown: 3,
      lapTimeMs: 0,
      isWrongWay: false,
      lapTimesMs: [],
      lastLapDeltaMs: null,
      isNewRecord: false,
    })),
  togglePause: () =>
    set((state) => {
      if (state.phase === 'racing') return { phase: 'paused' };
      if (state.phase === 'paused') return { phase: 'racing' };
      return state;
    }),
  completeLap: (lapMs) =>
    set(({ lapTimesMs, bestLapMs, isNewRecord }) => {
      const isRecord = bestLapMs === null || lapMs < bestLapMs;
      return {
        lapTimesMs: [...lapTimesMs, lapMs],
        lastLapDeltaMs: bestLapMs === null ? null : lapMs - bestLapMs,
        bestLapMs: isRecord ? lapMs : bestLapMs,
        isNewRecord: isNewRecord || isRecord,
      };
    }),
  finishRace: () => set({ phase: 'finished' }),
  returnToMenu: () =>
    set({ phase: 'menu', speedKmh: 0, isDrifting: false, fps: 0 }),
  setTelemetry: (telemetry) => set(telemetry),
  toggleMuted: () => set((state) => ({ muted: !state.muted })),
}));

useGameStore.subscribe(({ bestLapMs, muted }, previous) => {
  if (bestLapMs !== previous.bestLapMs || muted !== previous.muted) {
    writeSave({ version: 1, bestLapMs, muted });
  }
});
