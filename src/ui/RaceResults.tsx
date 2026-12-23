import { useEffect, useRef } from 'react';
import { PLAYER_CAR_ID } from '../sim/types';
import { getBestLapMs, useGameStore } from '../store/gameStore';
import { formatTime } from './formatTime';

/** The race comes out as a till receipt: racers are the items, place the total. */
export function RaceResults() {
  const trackName = useGameStore((s) => s.track.name);
  const racers = useGameStore((s) => s.racers);
  const standings = useGameStore((s) => s.standings);
  const lapTimesMs = useGameStore((s) => s.lapTimesMs);
  const bestLapMs = useGameStore(getBestLapMs);
  const isNewRecord = useGameStore((s) => s.isNewRecord);
  const startRace = useGameStore((s) => s.startRace);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const againRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    againRef.current?.focus();
  }, []);

  const place = standings.findIndex(({ id }) => id === PLAYER_CAR_ID) + 1;

  return (
    <section
      aria-label="Výsledky závodu"
      className="p-safe absolute inset-0 flex items-center justify-center gap-6 bg-slate-950/45 portrait:flex-col"
    >
      <div className="receipt relative w-72 bg-zinc-50 px-6 py-5 font-mono text-sm text-zinc-800">
        <h2 className="text-center text-base font-bold">Yo Mama's Broke</h2>
        <p className="text-center">Trať {trackName}</p>

        <ol className="mt-2 border-t border-dashed border-zinc-400 pt-2">
          {standings.map(({ id, totalMs }, i) => (
            <li
              key={id}
              className={`flex justify-between tabular-nums ${id === PLAYER_CAR_ID ? 'font-bold' : ''}`}
            >
              <span>
                {i + 1}.{' '}
                {id === PLAYER_CAR_ID
                  ? 'Ty'
                  : racers.find((racer) => racer.id === id)?.name}
              </span>
              <span>
                {totalMs === null ? 'ještě jede' : formatTime(totalMs)}
              </span>
            </li>
          ))}
        </ol>

        <p className="mt-2 flex items-baseline justify-between border-t border-dashed border-zinc-400 pt-2 text-xl font-bold tabular-nums">
          <span>Celkem</span>
          <span>{place}. místo</span>
        </p>
        <p className="flex justify-between tabular-nums">
          <span>Nejlepší kolo</span>
          <span>{formatTime(Math.min(...lapTimesMs))}</span>
        </p>
        {isNewRecord ? (
          <p className="stamp mx-auto mt-2 -mb-2 w-max rounded-md border-4 border-red-600/85 px-3 py-1 font-sans text-2xl font-black text-red-600/85">
            Nový rekord
          </p>
        ) : (
          <>
            <p className="flex justify-between tabular-nums">
              <span>Rekord na kolo</span>
              <span>{formatTime(bestLapMs ?? 0)}</span>
            </p>
            <p className="mt-2 text-center">Děkujeme, přijeďte zas.</p>
          </>
        )}
      </div>

      <div className="flex flex-col gap-3 portrait:flex-row">
        <button
          ref={againRef}
          type="button"
          onClick={startRace}
          className="min-h-12 rounded-xl bg-emerald-500 px-6 font-bold text-slate-950 active:bg-emerald-400"
        >
          Jet znovu
        </button>
        <button
          type="button"
          onClick={returnToMenu}
          className="min-h-12 rounded-xl bg-slate-800 px-6 font-semibold text-white active:bg-slate-600"
        >
          Menu
        </button>
      </div>
    </section>
  );
}
