import { getBestLapMs, useGameStore } from '../store/gameStore';
import { formatTime } from './formatTime';

export function LapPanel() {
  const totalLaps = useGameStore((s) => s.track.laps);
  const lap = useGameStore((s) =>
    Math.min(s.lapTimesMs.length + 1, s.track.laps),
  );
  const lapTime = useGameStore((s) => formatTime(s.lapTimeMs, 1));
  const bestLapMs = useGameStore(getBestLapMs);
  const place = useGameStore((s) => s.place);

  return (
    <div className="flex items-center gap-4 rounded-xl bg-slate-900/75 px-4 py-2 backdrop-blur-sm">
      <p className="text-center text-xs text-slate-300">
        <span
          key={place}
          className="count-pop block text-5xl leading-none font-black text-amber-300 tabular-nums"
        >
          {place}.
        </span>{' '}
        místo
      </p>
      <div>
        <p className="text-sm font-semibold text-slate-200">
          Kolo {lap}/{totalLaps}
        </p>
        <p className="text-3xl leading-tight font-black text-white tabular-nums">
          {lapTime}
        </p>
        {bestLapMs !== null && (
          <p className="text-xs text-slate-300 tabular-nums">
            Rekord {formatTime(bestLapMs)}
          </p>
        )}
      </div>
    </div>
  );
}
