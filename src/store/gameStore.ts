import { create } from 'zustand';

export type GamePhase = 'menu' | 'racing' | 'paused';

export interface GameTelemetry {
  speedKmh: number;
  isDrifting: boolean;
  fps: number;
}

export interface GameStoreState {
  phase: GamePhase;
  speedKmh: number;
  isDrifting: boolean;
  fps: number;
  muted: boolean;
  startRace: () => void;
  togglePause: () => void;
  returnToMenu: () => void;
  setTelemetry: (telemetry: GameTelemetry) => void;
  toggleMuted: () => void;
}

export const useGameStore = create<GameStoreState>((set) => ({
  phase: 'menu',
  speedKmh: 0,
  isDrifting: false,
  fps: 0,
  muted: false,
  startRace: () => set({ phase: 'racing' }),
  togglePause: () =>
    set((state) => {
      if (state.phase === 'racing') return { phase: 'paused' };
      if (state.phase === 'paused') return { phase: 'racing' };
      return state;
    }),
  returnToMenu: () =>
    set({ phase: 'menu', speedKmh: 0, isDrifting: false, fps: 0 }),
  setTelemetry: (telemetry) => set(telemetry),
  toggleMuted: () => set((state) => ({ muted: !state.muted })),
}));
