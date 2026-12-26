import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { buildMakeWayTrack, TARGET_SCORE_OPTIONS } from '../sim/makeWay';
import { TOYS, type ToyKind } from '../sim/racers';
import { TRACKS } from '../sim/tracks';
import { getWealthStatus } from '../sim/upgrades';
import {
  getPlayerToy,
  getSecondPlayerToy,
  useGameStore,
} from '../store/gameStore';
import { LEAFLET_SHARE } from '../store/menuLayout';
import { formatTime } from './formatTime';
import { GarageModal } from './GarageModal';
import { KeySettingsModal } from './KeySettingsModal';
import { ToyPicture } from './ToyPicture';
import { TrackPlan } from './TrackPlan';

interface MainMenuProps {
  onStart: () => void;
}

function nextFreeToy(
  current: ToyKind,
  blocked: ToyKind,
  step: 1 | -1,
): ToyKind {
  const index = TOYS.findIndex(({ kind }) => kind === current);
  for (let offset = 1; offset <= TOYS.length; offset += 1) {
    const candidate =
      TOYS[(index + offset * step + TOYS.length) % TOYS.length].kind;
    if (candidate !== blocked) return candidate;
  }
  return current;
}

/**
 * Advertising leaflet in which a child circles the toy and the track with a crayon.
 * It leaves a part of the screen to the children who show the picked toy.
 */
export function MainMenu({ onStart }: MainMenuProps) {
  const isOpen = useGameStore((s) => s.phase === 'menu');
  const playerCount = useGameStore((s) => s.playerCount);
  const pickedToy = useGameStore(getPlayerToy);
  const secondToy = useGameStore(getSecondPlayerToy);
  const gameMode = useGameStore((s) => s.gameMode);
  const classicTrack = useGameStore((s) => s.classicTrack);
  const makeWayTargetScore = useGameStore((s) => s.makeWayTargetScore);
  const bestLapsMs = useGameStore((s) => s.bestLapsMs);
  const keyBindings = useGameStore((s) => s.keyBindings);
  const money = useGameStore((s) => s.money);
  const upgrades = useGameStore((s) => s.upgrades);
  const setPlayerCount = useGameStore((s) => s.setPlayerCount);
  const setGameMode = useGameStore((s) => s.setGameMode);
  const setMakeWayTargetScore = useGameStore((s) => s.setMakeWayTargetScore);
  const pickToy = useGameStore((s) => s.pickToy);
  const pickSecondToy = useGameStore((s) => s.pickSecondToy);
  const pickTrack = useGameStore((s) => s.pickTrack);
  const starterMakeWayTrack = useMemo(() => buildMakeWayTrack([], 1), []);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [isKeysOpen, setIsKeysOpen] = useState(false);
  const [isGarageOpen, setIsGarageOpen] = useState(false);
  const [activePicker, setActivePicker] = useState<1 | 2>(1);
  const isModalOpen = isKeysOpen || isGarageOpen;
  const wealth = getWealthStatus(upgrades);

  // Arrows pick and Enter starts the race right away
  useEffect(() => {
    if (!isOpen) {
      setIsKeysOpen(false);
      setIsGarageOpen(false);
      return;
    }
    formRef.current
      ?.querySelector<HTMLInputElement>(':checked')
      ?.focus({ preventScroll: true });
  }, [isOpen]);

  // In 2-player mode both players can cycle their toys with their own left/right keys
  useEffect(() => {
    if (!isOpen || isModalOpen || playerCount !== 2) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.repeat) return;
      const [p1, p2] = keyBindings;
      if (event.code === p1.left) {
        event.preventDefault();
        pickToy(nextFreeToy(pickedToy, secondToy, -1));
        setActivePicker(1);
      } else if (event.code === p1.right) {
        event.preventDefault();
        pickToy(nextFreeToy(pickedToy, secondToy, 1));
        setActivePicker(1);
      } else if (event.code === p2.left) {
        event.preventDefault();
        pickSecondToy(nextFreeToy(secondToy, pickedToy, -1));
        setActivePicker(2);
      } else if (event.code === p2.right) {
        event.preventDefault();
        pickSecondToy(nextFreeToy(secondToy, pickedToy, 1));
        setActivePicker(2);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    isModalOpen,
    playerCount,
    keyBindings,
    pickedToy,
    secondToy,
    pickToy,
    pickSecondToy,
  ]);

  /** Up and down lead to the other row; left and right pick something in it. */
  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (isModalOpen) return;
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

  const handleToyPick = (kind: ToyKind) => {
    if (playerCount === 1) {
      pickToy(kind);
      return;
    }
    if (kind === pickedToy) {
      setActivePicker(1);
      pickToy(kind);
      return;
    }
    if (kind === secondToy) {
      setActivePicker(2);
      pickSecondToy(kind);
      return;
    }
    if (activePicker === 2) {
      pickSecondToy(kind);
    } else {
      pickToy(kind);
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isModalOpen) return;
    onStart();
  };

  return (
    <>
      <form
        ref={formRef}
        onKeyDown={handleKeyDown}
        onSubmit={handleSubmit}
        inert={!isOpen || isModalOpen}
        data-open={isOpen}
        style={{ '--share': `${LEAFLET_SHARE * 100}%` } as CSSProperties}
        className="leaflet text-ink"
      >
        <header className="flex items-start justify-between gap-[0.8em]">
          <h1 className="misprint shrink-0 font-toy text-[3.4em] leading-none whitespace-nowrap roomy:text-[4.8em] roomy:leading-[0.95]">
            Yo Mama's <br className="hidden roomy:block" />
            Broke
          </h1>
          <div className="flex min-w-0 flex-col items-end gap-[0.35em]">
            <div className="flex items-center gap-[0.55em]">
              <button
                type="button"
                onClick={() => setIsGarageOpen(true)}
                className="flex shrink-0 cursor-pointer items-center gap-[0.45em] rounded-[0.5em] border-[0.16em] border-ink bg-white px-[0.75em] py-[0.3em] font-sans text-[1em] font-bold whitespace-nowrap text-ink shadow-sm hover:bg-ink-pale/50"
              >
                <span className="tabular-nums">{money} Kč</span>
                <span className="rounded-[0.3em] bg-ink px-[0.45em] py-[0.12em] text-[0.88em] text-sun">
                  Dílna
                </span>
              </button>
              <MuteButton />
            </div>
            <p className="hidden text-right font-sans text-[1.05em] leading-tight font-bold text-ink-light roomy:block">
              {wealth.title}
            </p>
            <p className="hidden text-right font-toy text-[1.55em] leading-tight roomy:block">
              Závody hraček po celém bytě
            </p>
          </div>
        </header>

        <fieldset className="grid max-h-[17em] min-h-0 flex-10 grid-cols-4 gap-[0.9em]">
          <legend className="sr-only">Hračka</legend>
          {TOYS.map(({ kind, name, note }) => {
            const isP1 = kind === pickedToy;
            const isP2 = playerCount === 2 && kind === secondToy;
            return (
              <Offer
                key={kind}
                group="toy"
                name={name}
                note={note}
                isPicked={isP1}
                isSecondPicked={isP2}
                playerLabel={
                  playerCount === 2
                    ? isP1
                      ? '1. hráč'
                      : isP2
                        ? '2. hráč'
                        : undefined
                    : undefined
                }
                onPick={() => handleToyPick(kind)}
              >
                <ToyPicture toy={kind} />
              </Offer>
            );
          })}
        </fieldset>

        <div className="flex shrink-0 items-center justify-center gap-[0.6em]">
          <div className="flex overflow-hidden rounded-[0.45em] border-[0.16em] border-ink bg-white font-sans text-[1em] font-bold">
            <button
              type="button"
              aria-pressed={gameMode === 'classic'}
              onClick={() => setGameMode('classic')}
              className={`cursor-pointer px-[0.9em] py-[0.3em] transition-colors ${
                gameMode === 'classic'
                  ? 'bg-ink text-sun'
                  : 'text-ink hover:bg-ink-pale/50'
              }`}
            >
              Klasika (3 kola)
            </button>
            <button
              type="button"
              aria-pressed={gameMode === 'make-way'}
              onClick={() => setGameMode('make-way')}
              className={`cursor-pointer px-[0.9em] py-[0.3em] transition-colors ${
                gameMode === 'make-way'
                  ? 'bg-ink text-sun'
                  : 'text-ink hover:bg-ink-pale/50'
              }`}
            >
              Stavba dráhy
            </button>
          </div>
        </div>

        {gameMode === 'classic' ? (
          <fieldset className="grid max-h-[15.5em] min-h-0 flex-11 grid-cols-3 gap-[0.9em]">
            <legend className="sr-only">Trať</legend>
            {TRACKS.map((track) => (
              <Offer
                key={track.id}
                group="track"
                name={track.name}
                note={track.note}
                recordMs={bestLapsMs[track.id]}
                isPicked={track === classicTrack}
                onPick={() => pickTrack(track)}
              >
                <TrackPlan track={track} />
              </Offer>
            ))}
          </fieldset>
        ) : (
          <div className="halftone relative flex max-h-[15.5em] min-h-0 flex-11 items-center gap-[1.2em] rounded-[0.4em] bg-white px-[1.2em] py-[0.9em]">
            <div className="relative h-full w-[42%] shrink-0">
              <TrackPlan track={starterMakeWayTrack} />
            </div>
            <div className="relative flex min-w-0 flex-1 flex-col items-start gap-[0.55em]">
              <p className="font-toy text-[2em] leading-none text-ink">
                Postav si trať
              </p>
              <p className="font-sans text-[1em] leading-snug font-medium text-ink-light">
                +1 díl každé kolo · body za pořadí (4/3/2/1), půlku tratě (+1) a
                jízdu bez pádu (+1)
              </p>
              <div className="flex flex-wrap items-center gap-[0.45em] font-sans text-[1em] font-bold">
                <span className="text-ink">Cíl:</span>
                {TARGET_SCORE_OPTIONS.map((score) => (
                  <button
                    key={score}
                    type="button"
                    aria-pressed={makeWayTargetScore === score}
                    onClick={() => setMakeWayTargetScore(score)}
                    className={`cursor-pointer rounded-[0.4em] border-[0.14em] border-ink px-[0.75em] py-[0.2em] ${
                      makeWayTargetScore === score
                        ? 'bg-ink text-sun'
                        : 'bg-white text-ink hover:bg-ink-pale/50'
                    }`}
                  >
                    {score} b.
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex shrink-0 items-stretch gap-[0.9em]">
          <div className="flex shrink-0 flex-col justify-between gap-[0.45em] pointer-coarse:hidden">
            <div className="flex overflow-hidden rounded-[0.45em] border-[0.16em] border-ink bg-white font-sans text-[1.05em] font-bold">
              <button
                type="button"
                aria-pressed={playerCount === 1}
                onClick={() => {
                  setPlayerCount(1);
                  setActivePicker(1);
                }}
                className={`cursor-pointer px-[0.85em] py-[0.35em] transition-colors ${
                  playerCount === 1
                    ? 'bg-ink text-sun'
                    : 'text-ink hover:bg-ink-pale/50'
                }`}
              >
                1 hráč
              </button>
              <button
                type="button"
                aria-pressed={playerCount === 2}
                onClick={() => {
                  setPlayerCount(2);
                  setActivePicker(2);
                }}
                className={`cursor-pointer px-[0.85em] py-[0.35em] transition-colors ${
                  playerCount === 2
                    ? 'bg-ink text-sun'
                    : 'text-ink hover:bg-ink-pale/50'
                }`}
              >
                2 hráči
              </button>
            </div>

            <div className="flex gap-[0.45em]">
              {playerCount === 2 && (
                <div className="flex overflow-hidden rounded-[0.45em] border-[0.16em] border-ink bg-white font-sans text-[0.9em] font-bold">
                  <button
                    type="button"
                    aria-pressed={activePicker === 1}
                    onClick={() => setActivePicker(1)}
                    className={`cursor-pointer px-[0.55em] py-[0.25em] ${
                      activePicker === 1
                        ? 'bg-crayon text-white'
                        : 'text-crayon'
                    }`}
                  >
                    1P
                  </button>
                  <button
                    type="button"
                    aria-pressed={activePicker === 2}
                    onClick={() => setActivePicker(2)}
                    className={`cursor-pointer px-[0.55em] py-[0.25em] ${
                      activePicker === 2
                        ? 'bg-blue-700 text-white'
                        : 'text-blue-700'
                    }`}
                  >
                    2P
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => setIsKeysOpen(true)}
                className="flex-1 cursor-pointer rounded-[0.45em] border-[0.16em] border-ink bg-white px-[0.85em] py-[0.25em] font-sans text-[1em] font-bold text-ink hover:bg-ink-pale/50"
              >
                Klávesy
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="group ticket flex h-[5.6em] min-h-12 flex-1 cursor-pointer items-center justify-center gap-[1.2em] bg-ink text-sun outline-sun hover:bg-ink-light focus-visible:-outline-offset-[0.7em] focus-visible:outline-[0.2em] focus-visible:outline-dashed active:bg-ink-light"
          >
            <WindUpKeyIcon />
            <span className="font-toy text-[3.1em] leading-none">Start</span>
          </button>
        </div>
      </form>

      <KeySettingsModal
        isOpen={isOpen && isKeysOpen}
        onClose={() => setIsKeysOpen(false)}
      />
      <GarageModal
        isOpen={isOpen && isGarageOpen}
        onClose={() => setIsGarageOpen(false)}
      />
    </>
  );
}

interface OfferProps {
  group: string;
  name: string;
  note: string;
  recordMs?: number;
  isPicked: boolean;
  isSecondPicked?: boolean;
  playerLabel?: string;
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
  isSecondPicked = false,
  playerLabel,
  onPick,
  children,
}: OfferProps) {
  return (
    <label className="halftone relative flex min-h-0 min-w-0 cursor-pointer flex-col items-center bg-white px-[0.6em] pt-[0.9em] pb-[0.5em] text-center">
      <input
        type="radio"
        name={group}
        checked={isPicked}
        onClick={() => {
          if (isPicked) onPick();
        }}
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
      {playerLabel && (
        <span
          className={`absolute -top-[0.85em] left-[0.2em] z-20 rounded-[0.35em] px-[0.55em] py-[0.2em] font-sans text-[0.95em] leading-none font-bold text-white shadow-md ${
            isSecondPicked ? 'bg-blue-700' : 'bg-crayon'
          }`}
        >
          {playerLabel}
        </span>
      )}
      {isPicked && <CrayonRing />}
      {isSecondPicked && <CrayonRing color="blue" />}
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
function CrayonRing({ color = 'red' }: { color?: 'red' | 'blue' }) {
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
        className={`crayon-ring fill-none stroke-[0.42em] ${
          color === 'blue' ? 'stroke-blue-700/90' : 'stroke-crayon/90'
        }`}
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
