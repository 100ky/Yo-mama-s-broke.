import { useEffect, useRef, useState } from 'react';
import { PLAYER_CAR_ID, SECOND_PLAYER_CAR_ID } from '../sim/types';
import { getBestLapMs, useGameStore } from '../store/gameStore';
import { formatTime } from './formatTime';
import { GarageModal } from './GarageModal';

/** The race comes out as a till receipt: racers are the items, place the total. */
export function RaceResults() {
  const trackName = useGameStore((s) => s.track.name);
  const playerCount = useGameStore((s) => s.playerCount);
  const racers = useGameStore((s) => s.racers);
  const standings = useGameStore((s) => s.standings);
  const lapTimesMs = useGameStore((s) => s.lapTimesMs);
  const p2LapTimesMs = useGameStore((s) => s.p2LapTimesMs);
  const bestLapMs = useGameStore(getBestLapMs);
  const isNewRecord = useGameStore((s) => s.isNewRecord);
  const lastPayout = useGameStore((s) => s.lastPayout);
  const money = useGameStore((s) => s.money);
  const startRace = useGameStore((s) => s.startRace);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const againRef = useRef<HTMLButtonElement | null>(null);
  const [isGarageOpen, setIsGarageOpen] = useState(false);

  useEffect(() => {
    againRef.current?.focus();
  }, []);

  const isTwoPlayers = playerCount === 2;
  const p1Place = standings.findIndex(({ id }) => id === PLAYER_CAR_ID) + 1;
  const p2Place =
    standings.findIndex(({ id }) => id === SECOND_PLAYER_CAR_ID) + 1;
  const racerName = (id: string) =>
    racers.find((racer) => racer.id === id)?.name;

  return (
    <section
      aria-label="Výsledky závodu"
      className="p-safe absolute inset-0 flex items-center justify-center gap-6 bg-slate-950/45 portrait:flex-col"
    >
      <div className="receipt relative w-80 bg-zinc-50 px-6 py-5 font-mono text-sm text-zinc-800">
        <h2 className="text-center text-base font-bold">Yo Mama's Broke</h2>
        <p className="text-center">Trať {trackName}</p>

        <ol className="mt-2 border-t border-dashed border-zinc-400 pt-2">
          {standings.map(({ id, totalMs }, i) => {
            const isP1 = id === PLAYER_CAR_ID;
            const isP2 = isTwoPlayers && id === SECOND_PLAYER_CAR_ID;
            const label = isP1
              ? isTwoPlayers
                ? `Hráč 1 · ${racerName(id)}`
                : 'Ty'
              : isP2
                ? `Hráč 2 · ${racerName(id)}`
                : racerName(id);
            return (
              <li
                key={id}
                className={`flex justify-between gap-2 tabular-nums ${isP1 || isP2 ? 'font-bold' : ''}`}
              >
                <span className="truncate">
                  {i + 1}. {label}
                </span>
                <span className="shrink-0">
                  {totalMs === null ? 'ještě jede' : formatTime(totalMs)}
                </span>
              </li>
            );
          })}
        </ol>

        {isTwoPlayers ? (
          <div className="mt-2 border-t border-dashed border-zinc-400 pt-2 tabular-nums">
            <p className="flex justify-between text-base font-bold">
              <span>Duel</span>
              <span>
                {p1Place < p2Place ? 'Vyhrál Hráč 1' : 'Vyhrál Hráč 2'}
              </span>
            </p>
            <p className="flex justify-between">
              <span>Hráč 1 ({p1Place}.)</span>
              <span>
                {lapTimesMs.length > 0
                  ? formatTime(Math.min(...lapTimesMs))
                  : '—'}
              </span>
            </p>
            <p className="flex justify-between">
              <span>Hráč 2 ({p2Place}.)</span>
              <span>
                {p2LapTimesMs.length > 0
                  ? formatTime(Math.min(...p2LapTimesMs))
                  : '—'}
              </span>
            </p>
          </div>
        ) : (
          <>
            <p className="mt-2 flex items-baseline justify-between border-t border-dashed border-zinc-400 pt-2 text-xl font-bold tabular-nums">
              <span>Celkem</span>
              <span>{p1Place}. místo</span>
            </p>
            <p className="flex justify-between tabular-nums">
              <span>Nejlepší kolo</span>
              <span>{formatTime(Math.min(...lapTimesMs))}</span>
            </p>
          </>
        )}

        <div className="mt-2 border-t border-dashed border-zinc-400 pt-2 tabular-nums">
          <p className="flex justify-between font-bold text-emerald-700">
            <span>Výhra</span>
            <span>+{lastPayout} Kč</span>
          </p>
          <p className="flex justify-between text-xs text-zinc-600">
            <span>Kasa celkem</span>
            <span>{money} Kč</span>
          </p>
        </div>

        {isNewRecord ? (
          <p className="stamp mx-auto mt-2 -mb-2 w-max rounded-md border-4 border-red-600/85 px-3 py-1 font-sans text-2xl font-black text-red-600/85">
            Nový rekord
          </p>
        ) : (
          <>
            <p className="mt-2 flex justify-between tabular-nums">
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
          className="min-h-12 cursor-pointer rounded-xl bg-emerald-500 px-6 font-bold text-slate-950 active:bg-emerald-400"
        >
          Jet znovu
        </button>
        <button
          type="button"
          onClick={() => setIsGarageOpen(true)}
          className="min-h-12 cursor-pointer rounded-xl bg-amber-400 px-6 font-bold text-slate-950 active:bg-amber-300"
        >
          Dílna ({money} Kč)
        </button>
        <button
          type="button"
          onClick={returnToMenu}
          className="min-h-12 cursor-pointer rounded-xl bg-slate-800 px-6 font-semibold text-white active:bg-slate-600"
        >
          Menu
        </button>
      </div>

      <GarageModal
        isOpen={isGarageOpen}
        onClose={() => setIsGarageOpen(false)}
      />
    </section>
  );
}
