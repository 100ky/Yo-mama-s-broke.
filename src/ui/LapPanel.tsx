import { getBestLapMs, useGameStore } from '../store/gameStore';
import { formatTime } from './formatTime';

interface LapPanelProps {
  player?: 1 | 2;
  compact?: boolean;
}

export function LapPanel({ player = 1, compact = false }: LapPanelProps) {
  const gameMode = useGameStore((s) => s.gameMode);
  const makeWay = useGameStore((s) => s.makeWay);
  const racers = useGameStore((s) => s.racers);
  const totalLaps = useGameStore((s) => s.track.laps);
  const lap = useGameStore((s) =>
    Math.min(
      (player === 2 ? s.p2LapTimesMs.length : s.lapTimesMs.length) + 1,
      s.track.laps,
    ),
  );
  const lapTime = useGameStore((s) =>
    formatTime(player === 2 ? s.p2LapTimeMs : s.lapTimeMs, 1),
  );
  const bestLapMs = useGameStore(getBestLapMs);
  const place = useGameStore((s) => (player === 2 ? s.p2Place : s.place));
  const playerId =
    player === 2
      ? racers.find((r) => r.id === 'player-2')?.id
      : racers.find((r) => r.id === 'player')?.id;
  const makeWayScore =
    makeWay && playerId ? (makeWay.scores[playerId] ?? 0) : 0;

  return (
    <div
      className={`flex items-center rounded-xl bg-slate-900/85 ${
        compact ? 'gap-3 px-3 py-1.5' : 'gap-4 px-4 py-2'
      }`}
    >
      <p className="text-center text-xs text-slate-300">
        <span
          key={place}
          className={`count-pop block leading-none font-black tabular-nums ${
            compact ? 'text-3xl' : 'text-5xl'
          } ${player === 2 ? 'text-sky-300' : 'text-amber-300'}`}
        >
          {place}.
        </span>{' '}
        místo
      </p>
      <div>
        <p className="text-xs font-semibold text-slate-200">
          {gameMode === 'make-way' && makeWay
            ? `Kolo ${makeWay.round} · ${makeWayScore}/${makeWay.targetScore} b.`
            : `Kolo ${lap}/${totalLaps}`}
        </p>
        <p
          className={`leading-tight font-black text-white tabular-nums ${
            compact ? 'text-xl' : 'text-3xl'
          }`}
        >
          {lapTime}
        </p>
        {!compact && gameMode === 'classic' && bestLapMs !== null && (
          <p className="text-xs text-slate-300 tabular-nums">
            Rekord {formatTime(bestLapMs)}
          </p>
        )}
      </div>
    </div>
  );
}
