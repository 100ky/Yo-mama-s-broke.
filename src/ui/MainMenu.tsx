import { type SubmitEvent, useEffect, useRef } from 'react';
import { TRACKS } from '../sim/tracks';
import { useGameStore } from '../store/gameStore';
import { formatTime } from './formatTime';
import { TrackPlan } from './TrackPlan';

interface MainMenuProps {
  onStart: () => void;
}

/** Tracks are picked from a leaflet, the camera flies along the picked one. */
export function MainMenu({ onStart }: MainMenuProps) {
  const picked = useGameStore((s) => s.track);
  const bestLapsMs = useGameStore((s) => s.bestLapsMs);
  const pickTrack = useGameStore((s) => s.pickTrack);
  const formRef = useRef<HTMLFormElement | null>(null);

  // Arrows pick a track and Enter starts the race right away
  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>(':checked')?.focus();
  }, []);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onStart();
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="p-safe absolute inset-0 flex flex-col items-center justify-between"
    >
      <h1 className="outlined-text text-center text-4xl font-black text-amber-300 sm:text-5xl lg:text-7xl">
        Yo Mama's Broke
      </h1>

      <div className="flex w-full max-w-5xl items-center gap-4 portrait:flex-col">
        <fieldset className="grid min-w-0 flex-1 grid-cols-3 divide-x divide-zinc-300 bg-zinc-50 text-zinc-800 shadow-2xl portrait:w-full">
          <legend className="sr-only">Vyber trať</legend>
          {TRACKS.map((track) => {
            const bestLapMs = bestLapsMs[track.id];
            return (
              <label
                key={track.id}
                className="relative flex cursor-pointer flex-col items-center px-4 py-3"
              >
                <input
                  type="radio"
                  name="track"
                  checked={track === picked}
                  onChange={() => pickTrack(track)}
                  className="peer sr-only"
                />
                <span className="block h-[clamp(3.5rem,18dvh,8rem)] w-full">
                  <TrackPlan track={track} />
                </span>
                <span className="mt-1 text-base leading-tight font-bold decoration-red-600 decoration-3 underline-offset-3 peer-focus-visible:underline lg:text-xl">
                  {track.name}
                </span>
                <span className="text-xs text-zinc-600 tabular-nums lg:text-sm">
                  {bestLapMs === undefined
                    ? 'Zatím bez rekordu'
                    : `Rekord ${formatTime(bestLapMs)}`}
                </span>
                {track === picked && <CrayonRing />}
              </label>
            );
          })}
        </fieldset>

        <button
          type="submit"
          className="min-h-16 rounded-2xl bg-emerald-500 px-8 text-xl font-black text-slate-950 shadow-lg active:bg-emerald-400 lg:min-h-24 lg:px-10 lg:text-3xl"
        >
          Start
        </button>
      </div>
    </form>
  );
}

/** Drawn around the picked plan by a child. */
function CrayonRing() {
  return (
    <svg
      viewBox="0 0 200 130"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute -inset-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] overflow-visible"
    >
      <path
        d="M52 11C94 2 170 0 188 20C202 40 199 98 184 114C168 129 38 130 17 117C-1 103 1 34 15 19C30 5 84 5 126 12"
        pathLength={1}
        className="crayon-ring fill-none stroke-red-600/85"
        strokeWidth={5}
        strokeLinecap="round"
      />
    </svg>
  );
}
