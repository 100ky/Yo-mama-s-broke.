import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useRef,
} from 'react';
import { TOYS } from '../sim/racers';
import { TRACKS } from '../sim/tracks';
import { getPlayerToy, useGameStore } from '../store/gameStore';
import { LEAFLET_SHARE } from '../store/menuLayout';
import { formatTime } from './formatTime';
import { ToyPicture } from './ToyPicture';
import { TrackPlan } from './TrackPlan';

interface MainMenuProps {
  onStart: () => void;
}

/**
 * Advertising leaflet in which a child circles the toy and the track with a crayon.
 * It leaves a part of the screen to the children who show the picked toy.
 */
export function MainMenu({ onStart }: MainMenuProps) {
  const isOpen = useGameStore((s) => s.phase === 'menu');
  const pickedToy = useGameStore(getPlayerToy);
  const pickedTrack = useGameStore((s) => s.track);
  const bestLapsMs = useGameStore((s) => s.bestLapsMs);
  const pickToy = useGameStore((s) => s.pickToy);
  const pickTrack = useGameStore((s) => s.pickTrack);
  const formRef = useRef<HTMLFormElement | null>(null);

  // Arrows pick and Enter starts the race right away
  useEffect(() => {
    if (!isOpen) return;
    formRef.current
      ?.querySelector<HTMLInputElement>(':checked')
      ?.focus({ preventScroll: true });
  }, [isOpen]);

  /** Up and down lead to the other row; left and right pick something in it. */
  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    for (const input of event.currentTarget.querySelectorAll<HTMLInputElement>(
      ':checked',
    )) {
      if (input !== document.activeElement) {
        input.focus();
        return;
      }
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onStart();
  };

  return (
    <form
      ref={formRef}
      onKeyDown={handleKeyDown}
      onSubmit={handleSubmit}
      inert={!isOpen}
      data-open={isOpen}
      style={{ '--share': `${LEAFLET_SHARE * 100}%` } as CSSProperties}
      className="leaflet text-ink"
    >
      <header className="relative flex items-center justify-between roomy:items-start">
        <h1 className="misprint font-toy text-[3.75em] leading-none whitespace-nowrap roomy:text-[5.7em] roomy:leading-[0.95]">
          Yo Mama's <br className="hidden roomy:block" />
          Broke
        </h1>
        <p className="absolute right-0 bottom-[0.35em] hidden font-toy text-[2em] leading-tight roomy:block">
          Závody hraček <br />
          po celém bytě
        </p>
        <MuteButton />
      </header>

      <fieldset className="grid max-h-[17em] min-h-0 flex-10 grid-cols-4 gap-[0.9em]">
        <legend className="sr-only">Hračka</legend>
        {TOYS.map(({ kind, name, note }) => (
          <Offer
            key={kind}
            group="toy"
            name={name}
            note={note}
            isPicked={kind === pickedToy}
            onPick={() => pickToy(kind)}
          >
            <ToyPicture toy={kind} />
          </Offer>
        ))}
      </fieldset>

      <fieldset className="grid max-h-[17em] min-h-0 flex-11 grid-cols-3 gap-[0.9em]">
        <legend className="sr-only">Trať</legend>
        {TRACKS.map((track) => (
          <Offer
            key={track.id}
            group="track"
            name={track.name}
            note={track.note}
            recordMs={bestLapsMs[track.id]}
            isPicked={track === pickedTrack}
            onPick={() => pickTrack(track)}
          >
            <TrackPlan track={track} />
          </Offer>
        ))}
      </fieldset>

      <button
        type="submit"
        className="group ticket flex h-[5.6em] min-h-12 shrink-0 cursor-pointer items-center justify-center gap-[1.2em] bg-ink text-sun outline-sun hover:bg-ink-light focus-visible:-outline-offset-[0.7em] focus-visible:outline-[0.2em] focus-visible:outline-dashed active:bg-ink-light"
      >
        <WindUpKeyIcon />
        <span className="font-toy text-[3.1em] leading-none">Start</span>
      </button>
    </form>
  );
}

interface OfferProps {
  group: string;
  name: string;
  note: string;
  recordMs?: number;
  isPicked: boolean;
  onPick: () => void;
  children: ReactNode;
}

/** One thing in the leaflet: its picture, name and the record as a price tag. */
function Offer({
  group,
  name,
  note,
  recordMs,
  isPicked,
  onPick,
  children,
}: OfferProps) {
  return (
    <label className="halftone relative flex min-h-0 min-w-0 cursor-pointer flex-col items-center bg-white px-[0.6em] pt-[0.9em] pb-[0.5em] text-center">
      <input
        type="radio"
        name={group}
        checked={isPicked}
        onChange={onPick}
        className="peer sr-only"
      />
      <span className="relative block min-h-0 w-full flex-1">{children}</span>
      <span className="relative font-toy text-[1.7em] leading-tight decoration-crayon decoration-[0.14em] underline-offset-[0.14em] pointer-fine:peer-focus-visible:underline">
        {name}
      </span>
      <span className="relative hidden pb-[0.3em] text-[1.05em] leading-tight font-medium roomy:block">
        {note}
      </span>
      {recordMs !== undefined && <RecordTag ms={recordMs} />}
      {isPicked && <CrayonRing />}
    </label>
  );
}

/** Seconds are printed large and their fractions small, like the price in a shop. */
function RecordTag({ ms }: { ms: number }) {
  const time = formatTime(ms);
  const [seconds, fraction] = time.replace(/^0:0?/, '').split('.');

  return (
    <span className="absolute -top-[1em] -right-[0.5em] z-20 flex rotate-4 items-baseline rounded-[0.35em] bg-crayon px-[0.7em] py-[0.35em] text-white shadow-md">
      <span className="mr-[0.4em] text-[1.15em] leading-none font-semibold">
        Rekord
      </span>
      <span className="sr-only">{time}</span>
      <span aria-hidden="true" className="font-toy text-[1.8em] leading-none">
        {seconds}
        <span className="relative -top-[0.32em] ml-[0.08em] text-[0.62em]">
          {fraction}
        </span>
      </span>
    </span>
  );
}

/** Drawn around the picked thing by a child. */
function CrayonRing() {
  return (
    <svg
      viewBox="0 0 200 130"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[0.8em] z-10 h-[calc(100%+1.6em)] w-[calc(100%+1.6em)] overflow-visible"
    >
      <path
        d="M52 11C94 2 170 0 188 20C202 40 199 98 184 114C168 129 38 130 17 117C-1 103 1 34 15 19C30 5 84 5 126 12"
        pathLength={1}
        className="crayon-ring fill-none stroke-crayon/90 stroke-[0.42em]"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** It turns once somebody reaches for the start. */
function WindUpKeyIcon() {
  return (
    <svg
      viewBox="-10 -9 20 22"
      aria-hidden="true"
      className="wind-up-key h-[3.6em] w-[3.3em]"
    >
      <g fill="none" stroke="currentColor" strokeWidth={3.4}>
        <ellipse cx={-5} cy={-3.5} rx={3.2} ry={3.8} />
        <ellipse cx={5} cy={-3.5} rx={3.2} ry={3.8} />
        <path d="M0-4V12" />
      </g>
      <path d="M-3 6.5H3V10H-3Z" fill="currentColor" />
    </svg>
  );
}

/** Its touch area reaches up and to the left, where it has nothing to cover. */
function MuteButton() {
  const muted = useGameStore((s) => s.muted);
  const toggleMuted = useGameStore((s) => s.toggleMuted);

  return (
    <button
      type="button"
      aria-pressed={!muted}
      aria-label="Zvuk"
      onClick={toggleMuted}
      className="relative shrink-0 cursor-pointer rounded-[0.4em] after:absolute after:-right-2 after:-bottom-2 after:size-14"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="w-[3em]">
        <path d="M3 9v6h4l6 5V4L7 9Z" fill="currentColor" />
        <path
          d={
            muted
              ? 'M16 9l6 6M22 9l-6 6'
              : 'M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12'
          }
          fill="none"
          stroke="currentColor"
          strokeWidth={2.3}
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}
