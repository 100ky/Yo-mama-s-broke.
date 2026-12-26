import { useEffect, useRef, useState } from 'react';
import { PLAYER_CAR_ID, SECOND_PLAYER_CAR_ID } from '../sim/types';
import { getBestLapMs, useGameStore } from '../store/gameStore';
import { formatTime } from './formatTime';
import { GarageModal } from './GarageModal';

/** The race comes out as a till receipt: racers are the items, place the total. */
export function RaceResults() {
  const gameMode = useGameStore((s) => s.gameMode);
  const makeWay = useGameStore((s) => s.makeWay);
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
  const nextMakeWayRound = useGameStore((s) => s.nextMakeWayRound);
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
  const labelFor = (id: string) =>
    id === PLAYER_CAR_ID
      ? isTwoPlayers
        ? `Hráč 1 · ${racerName(id)}`
        : 'Ty'
      : isTwoPlayers && id === SECOND_PLAYER_CAR_ID
        ? `Hráč 2 · ${racerName(id)}`
        : racerName(id);

  if (gameMode === 'make-way' && makeWay) {
    const breakdownById = new Map(
      makeWay.lastRound.map((entry) => [entry.id, entry]),
    );
    const hasWinner = makeWay.winnerId !== null;
    const winnerLabel = makeWay.winnerId ? labelFor(makeWay.winnerId) : null;

    return (
      <section
        aria-label="Výsledky kola stavby dráhy"
        className="p-safe absolute inset-0 flex items-center justify-center gap-6 bg-slate-950/60 portrait:flex-col"
      >
        <div className="receipt relative w-full max-w-md bg-zinc-50 px-6 py-5 font-mono text-sm text-zinc-800">
          <h2 className="text-center text-base font-bold">
            Stavba dráhy · kolo {makeWay.round}
          </h2>
          <p className="text-center text-xs text-zinc-600">
            Cíl turnaje: {makeWay.targetScore} bodů
          </p>

          {hasWinner && winnerLabel && (
            <p className="mt-2 rounded-lg border-2 border-amber-500 bg-amber-100 px-3 py-1.5 text-center font-sans text-sm font-black text-amber-900">
              🏆 Šampion: {winnerLabel}!
            </p>
          )}
          {makeWay.isTieBreak && (
            <p className="mt-2 rounded-lg border-2 border-rose-500 bg-rose-100 px-3 py-1.5 text-center font-sans text-sm font-black text-rose-900">
              ROZSTŘEL! Shoda na prvním místě!
            </p>
          )}

          <ol className="mt-3 space-y-2.5 border-t border-dashed border-zinc-400 pt-3">
            {makeWay.tournamentOrder.map((id, idx) => {
              const entry = breakdownById.get(id);
              const prev = entry?.prevScore ?? makeWay.scores[id] ?? 0;
              const gained = entry?.roundTotal ?? 0;
              const total = makeWay.scores[id] ?? 0;
              const prevPct = Math.min(100, (prev / makeWay.targetScore) * 100);
              const gainPct = Math.min(
                100 - prevPct,
                (gained / makeWay.targetScore) * 100,
              );
              const isHuman =
                id === PLAYER_CAR_ID ||
                (isTwoPlayers && id === SECOND_PLAYER_CAR_ID);
              return (
                <li key={id} className={isHuman ? 'font-bold' : ''}>
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="truncate">
                      {idx + 1}. {labelFor(id)}
                    </span>
                    <span className="shrink-0">
                      {total}/{makeWay.targetScore} b.{' '}
                      {gained > 0 && (
                        <span className="text-emerald-700">(+{gained})</span>
                      )}
                    </span>
                  </div>
                  <div className="mt-1 flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className={isHuman ? 'bg-ink' : 'bg-zinc-500'}
                      style={{ width: `${prevPct}%` }}
                    />
                    <div
                      className="bg-emerald-500"
                      style={{ width: `${gainPct}%` }}
                    />
                  </div>
                  {entry && (
                    <div className="mt-1 flex flex-wrap gap-1 font-sans text-[10px] font-bold">
                      <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-zinc-800">
                        {entry.place}. místo +{entry.placePoints}
                      </span>
                      {entry.checkpointBonus > 0 && (
                        <span className="rounded bg-amber-200 px-1.5 py-0.5 text-amber-900">
                          🚩 Půlka +{entry.checkpointBonus}
                        </span>
                      )}
                      {entry.noFallBonus > 0 && (
                        <span className="rounded bg-emerald-200 px-1.5 py-0.5 text-emerald-900">
                          🛡️ Bez pádu +{entry.noFallBonus}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="mt-3 border-t border-dashed border-zinc-400 pt-2 tabular-nums">
            <p className="flex justify-between font-bold text-emerald-700">
              <span>Za kolo</span>
              <span>+{makeWay.roundPayout} Kč</span>
            </p>
            {makeWay.tournamentBonus > 0 && (
              <p className="flex justify-between font-bold text-amber-700">
                <span>Bonus za turnaj</span>
                <span>+{makeWay.tournamentBonus} Kč</span>
              </p>
            )}
            <p className="flex justify-between text-xs text-zinc-600">
              <span>Kasa celkem</span>
              <span>{money} Kč</span>
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 portrait:flex-row">
          <button
            ref={againRef}
            type="button"
            onClick={hasWinner ? startRace : nextMakeWayRound}
            className="min-h-12 cursor-pointer rounded-xl bg-emerald-500 px-6 font-bold text-slate-950 active:bg-emerald-400"
          >
            {hasWinner ? 'Nový turnaj' : 'Postavit další díl →'}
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
