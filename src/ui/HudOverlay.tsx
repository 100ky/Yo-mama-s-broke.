import { useGameStore } from '../store/gameStore';

export function HudOverlay() {
  const phase = useGameStore((s) => s.phase);
  const speedKmh = useGameStore((s) => s.speedKmh);
  const isDrifting = useGameStore((s) => s.isDrifting);
  const fps = useGameStore((s) => s.fps);
  const muted = useGameStore((s) => s.muted);
  const togglePause = useGameStore((s) => s.togglePause);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const returnToMenu = useGameStore((s) => s.returnToMenu);

  if (phase === 'menu') return null;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3 rounded-xl bg-slate-900/70 px-3 py-2 text-xs font-medium backdrop-blur-sm">
          <span>{fps} FPS</span>
          {isDrifting && (
            <span className="rounded bg-amber-500 px-1.5 py-0.5 font-bold text-slate-950">
              DRIFT
            </span>
          )}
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

      <div className="flex items-end justify-between">
        <p className="hidden rounded-lg bg-slate-900/60 px-3 py-1.5 text-xs text-slate-200 sm:block">
          WASD / šipky · Mezerník drift
        </p>

        <div className="ml-auto rounded-2xl bg-slate-900/75 px-4 py-2 text-right backdrop-blur-sm">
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
