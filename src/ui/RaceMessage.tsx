import { useGameStore } from '../store/gameStore';
import { formatDelta, formatTime } from './formatTime';

const START_SHOWN_MS = 1000;
const LAP_SHOWN_MS = 3000;

/** One message at a time: countdown, wrong way, or the lap just completed. */
export function RaceMessage() {
  const countdown = useGameStore((s) => s.countdown);
  const isWrongWay = useGameStore((s) => s.isWrongWay);
  const isStarting = useGameStore(
    (s) => s.lapTimesMs.length === 0 && s.lapTimeMs < START_SHOWN_MS,
  );
  const isLapFresh = useGameStore(
    (s) => s.lapTimesMs.length > 0 && s.lapTimeMs < LAP_SHOWN_MS,
  );

  if (countdown > 0 || isStarting) {
    return (
      <p
        key={countdown}
        className="outlined-text count-pop text-8xl font-black text-amber-300"
      >
        {countdown > 0 ? countdown : 'Start!'}
      </p>
    );
  }
  if (isWrongWay) {
    return (
      <p className="rounded-xl bg-rose-600 px-5 py-3 text-xl font-bold text-white">
        Jedeš v protisměru
      </p>
    );
  }
  return isLapFresh ? <CompletedLap /> : null;
}

function CompletedLap() {
  const lapMs = useGameStore((s) => s.lapTimesMs.at(-1) ?? 0);
  const deltaMs = useGameStore((s) => s.lastLapDeltaMs);

  return (
    <p className="outlined-text flex flex-col items-center font-black tabular-nums">
      <span className="text-5xl text-white">{formatTime(lapMs)}</span>
      {deltaMs !== null && (
        <span
          className={`text-3xl ${deltaMs < 0 ? 'text-emerald-300' : 'text-rose-300'}`}
        >
          {formatDelta(deltaMs)}
        </span>
      )}
    </p>
  );
}
