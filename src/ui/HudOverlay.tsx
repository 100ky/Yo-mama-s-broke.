import { useEffect, useState } from 'react';
import { formatBindingsHint, formatKeyCode } from '../input/keyBindings';
import { countBrokenParts, type ItemKind } from '../sim/types';
import { useGameStore } from '../store/gameStore';
import { KeySettingsModal } from './KeySettingsModal';
import { LapPanel } from './LapPanel';
import { RaceMessage } from './RaceMessage';

const ITEM_META: Readonly<Record<ItemKind, { name: string; icon: string }>> = {
  marble: { name: 'Skleněnka', icon: '🔵' },
  'homing-marble': { name: 'Magnetka', icon: '🔴' },
  lego: { name: 'Kostka', icon: '🧱' },
  'spring-boost': { name: 'Pružina', icon: '⚡' },
  'magnet-wrench': { name: 'Šroubovák', icon: '🔧' },
};

function ItemAndHealth({
  player,
  compact = false,
}: {
  player: 1 | 2;
  compact?: boolean;
}) {
  const heldItem = useGameStore((s) =>
    player === 2 ? s.p2HeldItem : s.heldItem,
  );
  const damageMask = useGameStore((s) =>
    player === 2 ? s.p2DamageMask : s.damageMask,
  );
  const hp = useGameStore((s) => (player === 2 ? s.p2Hp : s.hp));
  const maxHp = useGameStore((s) => (player === 2 ? s.p2MaxHp : s.maxHp));
  const itemKey = useGameStore((s) => s.keyBindings[player - 1].item);
  const broken = countBrokenParts(damageMask);
  const meta = heldItem ? ITEM_META[heldItem] : null;
  const hpPct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  const hpColor =
    hpPct > 60 ? 'bg-emerald-400' : hpPct > 30 ? 'bg-amber-400' : 'bg-rose-500';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 backdrop-blur-sm ${
          meta
            ? 'border-amber-400/70 bg-slate-900/85 text-amber-200'
            : 'border-dashed border-white/25 bg-slate-900/45 text-slate-400'
        } ${compact ? 'text-xs' : 'text-sm'}`}
      >
        <span aria-hidden="true">{meta ? meta.icon : '❓'}</span>
        <span className="font-bold">{meta ? meta.name : 'Krabička'}</span>
        <span className="rounded bg-white/10 px-1 font-sans text-[10px] font-semibold text-slate-200 pointer-coarse:hidden">
          {formatKeyCode(itemKey)}
        </span>
      </div>

      <div className="flex items-center gap-1.5 rounded-xl bg-slate-900/70 px-2.5 py-1 backdrop-blur-sm">
        <span aria-hidden="true" className="text-xs leading-none">
          ❤️
        </span>
        <div
          className={`overflow-hidden rounded-full bg-slate-700 ${
            compact ? 'h-2 w-14' : 'h-2.5 w-20'
          }`}
        >
          <div
            className={`h-full rounded-full transition-all duration-150 ${hpColor}`}
            style={{ width: `${hpPct}%` }}
          />
        </div>
        <span className="font-sans text-[11px] font-bold text-slate-100 tabular-nums">
          {hp}
        </span>

        <span className="mx-0.5 h-3 w-px bg-white/20" />

        <div className="flex items-center gap-1">
          {[0, 1, 2, 3].map((bit) => {
            const intact = (damageMask & (1 << bit)) === 0;
            return (
              <span
                key={bit}
                title={intact ? 'Díl drží' : 'Upadlý díl'}
                className={`h-2 w-2 rounded-full ${
                  intact ? 'bg-emerald-400' : 'bg-rose-500/70'
                }`}
              />
            );
          })}
        </div>
        {(broken >= 3 || hpPct <= 30) && (
          <span className="ml-0.5 text-[10px] font-bold text-rose-300">
            Seber šroubek!
          </span>
        )}
      </div>
    </div>
  );
}

export function HudOverlay() {
  const phase = useGameStore((s) => s.phase);
  const playerCount = useGameStore((s) => s.playerCount);
  const countdown = useGameStore((s) => s.countdown);
  const keyBindings = useGameStore((s) => s.keyBindings);
  const speedKmh = useGameStore((s) => s.speedKmh);
  const isDrifting = useGameStore((s) => s.isDrifting);
  const isBoosting = useGameStore((s) => s.isBoosting);
  const p2SpeedKmh = useGameStore((s) => s.p2SpeedKmh);
  const p2IsDrifting = useGameStore((s) => s.p2IsDrifting);
  const p2IsBoosting = useGameStore((s) => s.p2IsBoosting);
  const fps = useGameStore((s) => s.fps);
  const muted = useGameStore((s) => s.muted);
  const togglePause = useGameStore((s) => s.togglePause);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const startRace = useGameStore((s) => s.startRace);
  const [isKeysOpen, setIsKeysOpen] = useState(false);

  useEffect(() => {
    if (phase !== 'paused') setIsKeysOpen(false);
  }, [phase]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isKeysOpen) return;
      if (event.code === 'Escape' && !event.repeat) togglePause();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePause, isKeysOpen]);

  if (phase === 'menu' || phase === 'finished') return null;

  const isSplitHud = playerCount === 2 && countdown <= 3;

  return (
    <div className="pointer-events-none absolute inset-0">
      {isSplitHud ? (
        <div className="flex h-full flex-col">
          {/* Top half: Player 1 */}
          <div className="p-safe relative flex min-h-0 flex-1 flex-col justify-between">
            <div className="absolute inset-x-0 top-[18%] flex justify-center">
              <RaceMessage player={1} showGlobalCountdown={false} />
            </div>

            <div className="flex items-start justify-between">
              <div className="flex flex-col items-start gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-red-600/90 px-2 py-0.5 text-xs font-bold text-white">
                    Hráč 1
                  </span>
                  <ItemAndHealth player={1} compact />
                </div>
                <LapPanel player={1} compact />
                <div className="flex items-center gap-2 rounded-lg bg-slate-900/60 px-2.5 py-1 text-xs font-medium">
                  <span>{fps} FPS</span>
                  {isDrifting && (
                    <span className="rounded bg-amber-500 px-1.5 py-0.5 font-bold text-slate-950">
                      DRIFT
                    </span>
                  )}
                  {isBoosting && (
                    <span className="rounded bg-cyan-400 px-1.5 py-0.5 font-bold text-slate-950">
                      TURBO!
                    </span>
                  )}
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMuted}
                  className="min-h-10 min-w-10 rounded-xl bg-slate-900/75 px-3 text-xs font-semibold text-slate-100 backdrop-blur-sm active:bg-slate-700"
                >
                  {muted ? 'Zvuk OFF' : 'Zvuk ON'}
                </button>
                <button
                  type="button"
                  onClick={togglePause}
                  className="min-h-10 min-w-10 rounded-xl bg-slate-900/75 px-3 text-xs font-semibold text-slate-100 backdrop-blur-sm active:bg-slate-700"
                >
                  {phase === 'paused' ? 'Pokračovat' : 'Pauza'}
                </button>
              </div>
            </div>

            <div className="flex items-end justify-between">
              <p className="rounded-lg bg-slate-900/60 px-2.5 py-1 text-xs text-slate-200 pointer-coarse:hidden">
                {formatBindingsHint(keyBindings[0])}
              </p>
              <div className="rounded-xl bg-slate-900/75 px-3 py-1.5 text-right backdrop-blur-sm">
                <span className="text-2xl leading-none font-black text-white tabular-nums">
                  {speedKmh}
                </span>
                <span className="ml-1 text-xs font-semibold text-slate-300">
                  km/h
                </span>
              </div>
            </div>
          </div>

          <div className="h-0.5 shrink-0 border-y border-white/25 bg-slate-950/90" />

          {/* Bottom half: Player 2 */}
          <div className="p-safe relative flex min-h-0 flex-1 flex-col justify-between">
            <div className="absolute inset-x-0 top-[18%] flex justify-center">
              <RaceMessage player={2} showGlobalCountdown={false} />
            </div>

            <div className="flex items-start justify-between">
              <div className="flex flex-col items-start gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-blue-600/90 px-2 py-0.5 text-xs font-bold text-white">
                    Hráč 2
                  </span>
                  <ItemAndHealth player={2} compact />
                </div>
                <LapPanel player={2} compact />
                <div className="flex items-center gap-2">
                  {p2IsDrifting && (
                    <span className="rounded bg-sky-400 px-1.5 py-0.5 text-xs font-bold text-slate-950">
                      DRIFT
                    </span>
                  )}
                  {p2IsBoosting && (
                    <span className="rounded bg-cyan-400 px-1.5 py-0.5 text-xs font-bold text-slate-950">
                      TURBO!
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-end justify-between">
              <p className="rounded-lg bg-slate-900/60 px-2.5 py-1 text-xs text-slate-200 pointer-coarse:hidden">
                {formatBindingsHint(keyBindings[1])} · Esc pauza
              </p>
              <div className="rounded-xl bg-slate-900/75 px-3 py-1.5 text-right backdrop-blur-sm">
                <span className="text-2xl leading-none font-black text-white tabular-nums">
                  {p2SpeedKmh}
                </span>
                <span className="ml-1 text-xs font-semibold text-slate-300">
                  km/h
                </span>
              </div>
            </div>
          </div>

          {/* Shared countdown overlay */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <SharedCountdown />
          </div>
        </div>
      ) : (
        <div className="p-safe relative flex h-full flex-col justify-between">
          <div className="absolute inset-x-0 top-[16%] flex justify-center">
            <RaceMessage />
          </div>

          <div className="flex items-start justify-between">
            <div className="flex flex-col items-start gap-2">
              <LapPanel />
              <ItemAndHealth player={1} />
              <div className="flex items-center gap-2 rounded-lg bg-slate-900/60 px-3 py-1.5 text-xs font-medium">
                <span>{fps} FPS</span>
                {isDrifting && (
                  <span className="rounded bg-amber-500 px-1.5 py-0.5 font-bold text-slate-950">
                    DRIFT
                  </span>
                )}
                {isBoosting && (
                  <span className="rounded bg-cyan-400 px-1.5 py-0.5 font-bold text-slate-950">
                    TURBO!
                  </span>
                )}
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMuted}
                className="min-h-11 min-w-11 rounded-xl bg-slate-900/75 px-3 text-xs font-semibold text-slate-100 backdrop-blur-sm active:bg-slate-700"
              >
                {muted ? 'Zvuk OFF' : 'Zvuk ON'}
              </button>
              <button
                type="button"
                onClick={togglePause}
                className="min-h-11 min-w-11 rounded-xl bg-slate-900/75 px-3 text-xs font-semibold text-slate-100 backdrop-blur-sm active:bg-slate-700"
              >
                {phase === 'paused' ? 'Pokračovat' : 'Pauza'}
              </button>
            </div>
          </div>

          <div className="flex items-end justify-between pointer-coarse:justify-center">
            <p className="rounded-lg bg-slate-900/60 px-3 py-1.5 text-xs text-slate-200 pointer-coarse:hidden">
              {formatBindingsHint(keyBindings[0])} · Esc pauza
            </p>

            <div className="rounded-2xl bg-slate-900/75 px-4 py-2 text-right backdrop-blur-sm">
              <span className="text-3xl leading-none font-black text-white tabular-nums">
                {speedKmh}
              </span>
              <span className="ml-1 text-xs font-semibold text-slate-300">
                km/h
              </span>
            </div>
          </div>
        </div>
      )}

      {phase === 'paused' && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900/95 p-6 shadow-xl">
            <h2 className="text-xl font-bold text-white">Pauza</h2>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="min-h-12 cursor-pointer rounded-xl bg-emerald-500 px-5 font-semibold text-slate-950 active:bg-emerald-400"
              >
                Pokračovat
              </button>
              <button
                type="button"
                onClick={startRace}
                className="min-h-12 cursor-pointer rounded-xl bg-slate-700 px-5 font-semibold text-white active:bg-slate-600"
              >
                Začít znovu
              </button>
              <button
                type="button"
                onClick={() => setIsKeysOpen(true)}
                className="min-h-12 cursor-pointer rounded-xl bg-slate-700 px-5 font-semibold text-white pointer-coarse:hidden active:bg-slate-600"
              >
                Klávesy
              </button>
              <button
                type="button"
                onClick={returnToMenu}
                className="min-h-12 cursor-pointer rounded-xl bg-slate-700 px-5 font-semibold text-white active:bg-slate-600"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}

      <KeySettingsModal
        isOpen={phase === 'paused' && isKeysOpen}
        onClose={() => setIsKeysOpen(false)}
      />
    </div>
  );
}

function SharedCountdown() {
  const countdown = useGameStore((s) => s.countdown);
  const isStarting = useGameStore(
    (s) => s.lapTimesMs.length === 0 && s.lapTimeMs < 1000,
  );
  if (countdown <= 0 && !isStarting) return null;
  return (
    <p
      key={countdown}
      className="outlined-text count-pop text-8xl font-black text-amber-300"
    >
      {countdown > 0 ? countdown : 'Start!'}
    </p>
  );
}
