import { create } from 'zustand';
import { type RacerDefinition, TOY_RACERS } from '../sim/racers';
import type { Standing } from '../sim/standings';
import type { TrackDefinition } from '../sim/track';
import { TRACKS } from '../sim/tracks';
import { COUNTDOWN_TICKS, FIXED_DT } from '../sim/types';
import { loadSave, writeSave } from './saveStorage';

export type GamePhase = 'menu' | 'racing' | 'paused' | 'finished';

export interface GameTelemetry {
  speedKmh: number;
  isDrifting: boolean;
  fps: number;
  /**
   * Seconds left until GO, 0 once the race is running. The toys are only being
   * put on the grid before the last three.
   */
  countdown: number;
  /** Running time of the current lap. */
  lapTimeMs: number;
  /** Current place of the player, 1 for the leader. */
  place: number;
  isWrongWay: boolean;
}

export interface GameStoreState extends GameTelemetry {
  phase: GamePhase;
  muted: boolean;
  /** The picked track, which the engine shows. */
  track: TrackDefinition;
  /** Everybody in the race including the player, in grid order. */
  racers: readonly RacerDefinition[];
  /** Changes when the toys go back to the grid, which the engine takes care of. */
  raceId: number;
  /** Laps completed in the current race. */
  lapTimesMs: readonly number[];
  /** Last lap against the record it had to beat; null if there was none. */
  lastLapDeltaMs: number | null;
  /** Saved records by the id of the track; getBestLapMs picks the current one. */
  bestLapsMs: Readonly<Record<string, number>>;
  /** The current race has set the record. */
  isNewRecord: boolean;
  /** Results from the winner to the last racer, empty until the player's finish. */
  standings: readonly Standing[];
  pickTrack: (track: TrackDefinition) => void;
  startRace: () => void;
  togglePause: () => void;
  completeLap: (lapMs: number) => void;
  /** Opens the results; called again whenever another racer arrives. */
  finishRace: (standings: readonly Standing[]) => void;
  returnToMenu: () => void;
  setTelemetry: (telemetry: GameTelemetry) => void;
  toggleMuted: () => void;
}

/** Record of the picked track [ms], null as long as there is none. */
export function getBestLapMs({
  track,
  bestLapsMs,
}: GameStoreState): number | null {
  return bestLapsMs[track.id] ?? null;
}

const save = loadSave();

export const useGameStore = create<GameStoreState>((set) => ({
  phase: 'menu',
  speedKmh: 0,
  isDrifting: false,
  fps: 0,
  countdown: 0,
  lapTimeMs: 0,
  place: TOY_RACERS.length,
  isWrongWay: false,
  muted: save.muted,
  track: TRACKS[0],
  racers: TOY_RACERS,
  raceId: 0,
  lapTimesMs: [],
  lastLapDeltaMs: null,
  bestLapsMs: save.bestLapsMs,
  isNewRecord: false,
  standings: [],
  pickTrack: (track) => set({ track }),
  startRace: () =>
    set((state) => ({
      phase: 'racing',
      raceId: state.raceId + 1,
      speedKmh: 0,
      isDrifting: false,
      countdown: Math.ceil(COUNTDOWN_TICKS * FIXED_DT),
      lapTimeMs: 0,
      place: state.racers.length,
      isWrongWay: false,
      lapTimesMs: [],
      lastLapDeltaMs: null,
      isNewRecord: false,
      standings: [],
    })),
  togglePause: () =>
    set((state) => {
      if (state.phase === 'racing') return { phase: 'paused' };
      if (state.phase === 'paused') return { phase: 'racing' };
      return state;
    }),
  completeLap: (lapMs) =>
    set((state) => {
      const { track, lapTimesMs, bestLapsMs, isNewRecord } = state;
      const bestLapMs = getBestLapMs(state);
      const isRecord = bestLapMs === null || lapMs < bestLapMs;
      return {
        lapTimesMs: [...lapTimesMs, lapMs],
        lastLapDeltaMs: bestLapMs === null ? null : lapMs - bestLapMs,
        bestLapsMs: isRecord
          ? { ...bestLapsMs, [track.id]: lapMs }
          : bestLapsMs,
        isNewRecord: isNewRecord || isRecord,
      };
    }),
  finishRace: (standings) => set({ phase: 'finished', standings }),
  returnToMenu: () =>
    set((state) => ({
      phase: 'menu',
      raceId: state.raceId + 1,
      speedKmh: 0,
      isDrifting: false,
      fps: 0,
    })),
  setTelemetry: (telemetry) => set(telemetry),
  toggleMuted: () => set((state) => ({ muted: !state.muted })),
}));

useGameStore.subscribe(({ bestLapsMs, muted }, previous) => {
  if (bestLapsMs !== previous.bestLapsMs || muted !== previous.muted) {
    writeSave({ version: 2, bestLapsMs, muted });
  }
});
