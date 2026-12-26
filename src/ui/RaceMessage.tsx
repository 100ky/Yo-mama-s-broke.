import { FIXED_DT, WINDING_TICKS } from '../sim/types';
import { useGameStore } from '../store/gameStore';
import { formatDelta, formatTime } from './formatTime';

const WINDING_SECONDS = WINDING_TICKS * FIXED_DT;
const START_SHOWN_MS = 1000;
const LAP_SHOWN_MS = 3000;

interface RaceMessageProps {
  player?: 1 | 2;
  showGlobalCountdown?: boolean;
}

/** One message at a time: track, countdown, finished, wrong way, or completed lap. */
export function RaceMessage({
  player = 1,
  showGlobalCountdown = true,
}: RaceMessageProps) {
  const trackName = useGameStore((s) => s.track.name);
  const countdown = useGameStore((s) => s.countdown);
  const totalLaps = useGameStore((s) => s.track.laps);
  const isWrongWay = useGameStore((s) =>
    player === 2 ? s.p2IsWrongWay : s.isWrongWay,
  );
  const place = useGameStore((s) => (player === 2 ? s.p2Place : s.place));
  const lapsCompleted = useGameStore((s) =>
    player === 2 ? s.p2LapTimesMs.length : s.lapTimesMs.length,
  );
  const currentLapTimeMs = useGameStore((s) =>
    player === 2 ? s.p2LapTimeMs : s.lapTimeMs,
  );
  const isStarting = lapsCompleted === 0 && currentLapTimeMs < START_SHOWN_MS;
  const isLapFresh = lapsCompleted > 0 && currentLapTimeMs < LAP_SHOWN_MS;

  if (showGlobalCountdown && countdown > WINDING_SECONDS) {
    return (
      <p className="outlined-text text-6xl font-black text-white">
        {trackName}
      </p>
    );
  }
  if (showGlobalCountdown && (countdown > 0 || isStarting)) {
    return (
      <p
        key={countdown}
        className="outlined-text count-pop text-8xl font-black text-amber-300"
      >
        {countdown > 0 ? countdown : 'Start!'}
      </p>
    );
  }
  if (lapsCompleted >= totalLaps) {
    return (
      <p className="rounded-xl bg-emerald-600/90 px-5 py-2 text-lg font-bold text-white">
        V cíli! ({place}. místo)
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
  return isLapFresh ? <CompletedLap player={player} /> : null;
}

function CompletedLap({ player }: { player: 1 | 2 }) {
  const lapMs = useGameStore(
    (s) => (player === 2 ? s.p2LapTimesMs : s.lapTimesMs).at(-1) ?? 0,
  );
  const deltaMs = useGameStore((s) =>
    player === 2 ? s.p2LastLapDeltaMs : s.lastLapDeltaMs,
  );

  return (
    <p className="outlined-text flex flex-col items-center font-black tabular-nums">
      <span className="text-4xl text-white">{formatTime(lapMs)}</span>
      {deltaMs !== null && (
        <span
          className={`text-2xl ${deltaMs < 0 ? 'text-emerald-300' : 'text-rose-300'}`}
        >
          {formatDelta(deltaMs)}
        </span>
      )}
    </p>
  );
}
