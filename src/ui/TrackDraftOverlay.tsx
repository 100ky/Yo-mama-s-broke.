import { useEffect, useMemo, useState } from 'react';
import {
  appendMakeWayPiece,
  buildMakeWayTrack,
  getTrackPieceMeta,
  MAX_MAKE_WAY_PIECES,
  type TrackPieceId,
} from '../sim/makeWay';
import { PLAYER_CAR_ID, SECOND_PLAYER_CAR_ID } from '../sim/types';
import { useGameStore } from '../store/gameStore';
import { TrackPlan } from './TrackPlan';

const TAG_COLORS: Readonly<Record<string, string>> = {
  Rychlost: 'bg-cyan-400 text-slate-950',
  Zatáčky: 'bg-sky-300 text-slate-950',
  Skok: 'bg-amber-400 text-slate-950',
  Nebezpečí: 'bg-rose-500 text-white',
  Vlny: 'bg-emerald-400 text-slate-950',
  Drift: 'bg-indigo-400 text-white',
  Riziko: 'bg-orange-500 text-white',
};

export function TrackDraftOverlay() {
  const makeWay = useGameStore((s) => s.makeWay);
  const racers = useGameStore((s) => s.racers);
  const playerCount = useGameStore((s) => s.playerCount);
  const keyBindings = useGameStore((s) => s.keyBindings);
  const pickDraftPiece = useGameStore((s) => s.pickDraftPiece);
  const returnToMenu = useGameStore((s) => s.returnToMenu);

  const [focusedIndex, setFocusedIndex] = useState(0);
  const draftOptions = makeWay?.draftOptions ?? [];
  const draftTurn = makeWay?.draftTurn ?? 1;
  const round = makeWay?.round ?? 1;

  // Reset cursor when a new set of options arrives (next round or P2 turn)
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset focus on turn/round change
  useEffect(() => {
    setFocusedIndex(0);
  }, [round, draftTurn]);

  const activePieceId: TrackPieceId | null =
    draftOptions[focusedIndex] ?? draftOptions[0] ?? null;

  const previewTrack = useMemo(() => {
    const base = makeWay?.pieces ?? [];
    const previewPieces = activePieceId
      ? appendMakeWayPiece(base, activePieceId)
      : base;
    return buildMakeWayTrack(previewPieces, round);
  }, [makeWay?.pieces, activePieceId, round]);

  useEffect(() => {
    if (draftOptions.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const bindings = keyBindings[playerCount === 2 ? draftTurn - 1 : 0];
      if (event.code === 'Escape') {
        event.preventDefault();
        returnToMenu();
        return;
      }
      if (event.code === 'ArrowLeft' || event.code === bindings.left) {
        event.preventDefault();
        setFocusedIndex(
          (i) => (i - 1 + draftOptions.length) % draftOptions.length,
        );
      } else if (event.code === 'ArrowRight' || event.code === bindings.right) {
        event.preventDefault();
        setFocusedIndex((i) => (i + 1) % draftOptions.length);
      } else if (
        event.code === 'Enter' ||
        event.code === 'Space' ||
        event.code === bindings.item ||
        event.code === bindings.gas
      ) {
        const chosen = draftOptions[focusedIndex];
        if (chosen) {
          event.preventDefault();
          pickDraftPiece(chosen);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    draftOptions,
    draftTurn,
    focusedIndex,
    keyBindings,
    pickDraftPiece,
    playerCount,
    returnToMenu,
  ]);

  if (!makeWay) return null;

  const scoreOrder = [...racers].sort(
    (a, b) => (makeWay.scores[b.id] ?? 0) - (makeWay.scores[a.id] ?? 0),
  );
  const botAddedMeta = makeWay.botAddedPiece
    ? getTrackPieceMeta(makeWay.botAddedPiece)
    : null;

  return (
    <section
      aria-label="Stavba dráhy"
      className="p-safe absolute inset-0 flex flex-col justify-between gap-3 bg-slate-950/75"
    >
      {/* Header + live scoreboard */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="rounded-2xl border-2 border-sun bg-ink px-4 py-2.5 text-white shadow-lg">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-toy text-2xl leading-none text-sun">
              Kolo {makeWay.round} · Stavba dráhy
            </h2>
            {playerCount === 2 && (
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-black uppercase ${
                  draftTurn === 1
                    ? 'bg-crayon text-white'
                    : 'bg-blue-600 text-white'
                }`}
              >
                {draftTurn}. hráč vybírá
              </span>
            )}
          </div>
          <p className="mt-1 text-xs font-medium text-ink-pale">
            Dílů na dráze: {makeWay.pieces.length}/{MAX_MAKE_WAY_PIECES} · Cíl:{' '}
            {makeWay.targetScore} bodů
            {botAddedMeta ? ` · Soupeř přidal: ${botAddedMeta.name}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {scoreOrder.map((racer) => {
            const isP1 = racer.id === PLAYER_CAR_ID;
            const isP2 = playerCount === 2 && racer.id === SECOND_PLAYER_CAR_ID;
            const score = makeWay.scores[racer.id] ?? 0;
            const label = isP1
              ? playerCount === 2
                ? `Hráč 1`
                : 'Ty'
              : isP2
                ? 'Hráč 2'
                : racer.name;
            return (
              <div
                key={racer.id}
                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums ${
                  isP1
                    ? 'border-red-400/70 bg-slate-900/95 text-white'
                    : isP2
                      ? 'border-sky-400/70 bg-slate-900/95 text-white'
                      : 'border-white/20 bg-slate-900/90 text-slate-200'
                }`}
              >
                <span>{label}</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-sun">
                  {score}/{makeWay.targetScore} b.
                </span>
              </div>
            );
          })}
          <button
            type="button"
            onClick={returnToMenu}
            className="min-h-10 cursor-pointer rounded-xl border border-white/20 bg-slate-900/90 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Menu
          </button>
        </div>
      </div>

      {/* Live 2.5D preview of the growing circuit */}
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col items-center justify-center rounded-2xl border-2 border-white/15 bg-slate-900/85 p-3 shadow-xl">
        <div className="mb-1 flex w-full items-center justify-between text-[11px] font-semibold text-slate-300">
          <span>Náhled trati po přiložení dílu</span>
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="inline-block h-1 w-3 rounded bg-amber-400" /> bez
              svodidel
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-1 w-3 rounded bg-crayon" /> skok
            </span>
          </span>
        </div>
        <div className="min-h-0 w-full flex-1">
          <TrackPlan track={previewTrack} />
        </div>
      </div>

      {/* 3 draftable track pieces */}
      <div className="mx-auto grid w-full max-w-4xl grid-cols-3 gap-3">
        {draftOptions.map((pieceId, index) => {
          const meta = getTrackPieceMeta(pieceId);
          const isFocused = index === focusedIndex;
          const tagClass =
            TAG_COLORS[meta.tag] ?? 'bg-slate-200 text-slate-900';
          return (
            <button
              key={`${round}-${draftTurn}-${pieceId}`}
              type="button"
              onMouseEnter={() => setFocusedIndex(index)}
              onFocus={() => setFocusedIndex(index)}
              onClick={() => pickDraftPiece(pieceId)}
              className={`flex cursor-pointer flex-col items-start justify-between gap-2 rounded-2xl border-2 p-3 text-left transition-transform ${
                isFocused
                  ? '-translate-y-1 border-sun bg-white text-ink shadow-xl'
                  : 'border-white/25 bg-slate-900/95 text-white hover:border-amber-300'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${tagClass}`}
                >
                  {meta.tag}
                </span>
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    isFocused ? 'text-ink-light' : 'text-slate-400'
                  }`}
                >
                  +{meta.length} m
                </span>
              </div>
              <div>
                <p className="font-toy text-lg leading-tight">{meta.name}</p>
                <p
                  className={`mt-0.5 text-xs leading-snug ${
                    isFocused ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  {meta.note}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
