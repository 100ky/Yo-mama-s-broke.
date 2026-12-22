import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';
import { LapPanel } from './LapPanel';
import { RaceMessage } from './RaceMessage';

export function HudOverlay() {
  const phase = useGameStore((s) => s.phase);
  const speedKmh = useGameStore((s) => s.speedKmh);
  const isDrifting = useGameStore((s) => s.isDrifting);
  const fps = useGameStore((s) => s.fps);
  const muted = useGameStore((s) => s.muted);
  const togglePause = useGameStore((s) => s.togglePause);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const startRace = useGameStore((s) => s.startRace);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && !event.repeat) togglePause();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePause]);

  if (phase === 'menu' || phase === 'finished') return null;

  return (
    <div className="p-safe pointer-events-none absolute inset-0 flex flex-col justify-between">
      <div className="absolute inset-x-0 top-[16%] flex justify-center">
        <RaceMessage />
      </div>

      <div className="flex items-start justify-between">
        <div className="flex flex-col items-start gap-2">
          <LapPanel />
          <div className="flex items-center gap-3 rounded-lg bg-slate-900/60 px-3 py-1.5 text-xs font-medium">
            <span>{fps} FPS</span>
            {isDrifting && (
              <span className="rounded bg-amber-500 px-1.5 py-0.5 font-bold text-slate-950">
                DRIFT
              </span>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMuted}
            className="min-h-11 min-w-11 rounded-xl bg-slate-900/75 px-3 text-xs font-semibold text-slate-100 backdrop-blur-sm active:bg-slate-700"
          >
            {muted ? 'Zvuk OFF' : 'Zvuk ON'}
          </button>
          <button
            type="button"
            onClick={togglePause}
            className="min-h-11 min-w-11 rounded-xl bg-slate-900/75 px-3 text-xs font-semibold text-slate-100 backdrop-blur-sm active:bg-slate-700"
          >
            {phase === 'paused' ? 'Pokračovat' : 'Pauza'}
          </button>
        </div>
      </div>

      <div className="flex items-end justify-between pointer-coarse:justify-center">
        <p className="rounded-lg bg-slate-900/60 px-3 py-1.5 text-xs text-slate-200 pointer-coarse:hidden">
          WASD / šipky · Mezerník drift · Esc pauza
        </p>

        <div className="rounded-2xl bg-slate-900/75 px-4 py-2 text-right backdrop-blur-sm">
          <span className="text-3xl font-black tabular-nums leading-none text-white">
            {speedKmh}
          </span>
          <span className="ml-1 text-xs font-semibold text-slate-300">
            km/h
          </span>
        </div>
      </div>

      {phase === 'paused' && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900/95 p-6 shadow-xl">
            <h2 className="text-xl font-bold text-white">Pauza</h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="min-h-12 rounded-xl bg-emerald-500 px-5 font-semibold text-slate-950 active:bg-emerald-400"
              >
                Pokračovat
              </button>
              <button
                type="button"
                onClick={startRace}
                className="min-h-12 rounded-xl bg-slate-700 px-5 font-semibold text-white active:bg-slate-600"
              >
                Začít znovu
              </button>
              <button
                type="button"
                onClick={returnToMenu}
                className="min-h-12 rounded-xl bg-slate-700 px-5 font-semibold text-white active:bg-slate-600"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
