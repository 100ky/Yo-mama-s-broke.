import { useEffect } from 'react';
import {
  getUpgradeCost,
  getWealthStatus,
  type UpgradeStat,
} from '../sim/upgrades';
import { useGameStore } from '../store/gameStore';

interface GarageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const UPGRADE_ITEMS: readonly {
  stat: UpgradeStat;
  name: string;
  desc: string;
  badge: string;
}[] = [
  {
    stat: 'sturdy',
    name: 'Šroubky & Drát',
    desc: 'Auto drží pohromadě a tolik se nerozpadá',
    badge: '🔩',
  },
  {
    stat: 'spring',
    name: 'Silnější pružina',
    desc: 'Vyšší maximálka a silnější odpich',
    badge: '⚙️',
  },
  {
    stat: 'wheels',
    name: 'Nová kolečka',
    desc: 'Lepší zatáčení a delší zrychlení',
    badge: '🛞',
  },
];

export function GarageModal({ isOpen, onClose }: GarageModalProps) {
  const money = useGameStore((s) => s.money);
  const upgrades = useGameStore((s) => s.upgrades);
  const buyUpgrade = useGameStore((s) => s.buyUpgrade);
  const resetProgress = useGameStore((s) => s.resetProgress);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const status = getWealthStatus(upgrades);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dílna"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">Dílna</h2>
            <p className="text-sm font-semibold text-amber-300">
              {status.title}
            </p>
            <p className="text-xs text-slate-400">{status.note}</p>
          </div>
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-right">
            <span className="block text-[10px] font-semibold tracking-wide text-amber-200 uppercase">
              Kasa
            </span>
            <span className="font-sans text-lg font-black text-amber-300 tabular-nums">
              {money} Kč
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {UPGRADE_ITEMS.map(({ stat, name, desc, badge }) => {
            const level = upgrades[stat];
            const cost = getUpgradeCost(level);
            const canAfford = cost !== null && money >= cost;
            return (
              <div
                key={stat}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-950/60 p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-xl"
                  >
                    {badge}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">{name}</p>
                    <p className="text-xs text-slate-400">{desc}</p>
                    <div className="mt-1.5 flex gap-1.5">
                      {[1, 2, 3, 4].map((pip) => (
                        <span
                          key={pip}
                          className={`h-2 w-6 rounded-full ${
                            pip <= level ? 'bg-emerald-400' : 'bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => buyUpgrade(stat)}
                  className={`min-h-11 min-w-24 shrink-0 rounded-xl px-3 font-sans text-sm font-bold tabular-nums transition-colors ${
                    cost === null
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : canAfford
                        ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'cursor-not-allowed bg-slate-800 text-slate-500'
                  }`}
                >
                  {cost === null ? 'MAX' : `${cost} Kč`}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={resetProgress}
            className="min-h-11 cursor-pointer rounded-xl bg-slate-800 px-4 text-xs font-semibold text-slate-300 hover:bg-slate-700"
          >
            Začít na mizině
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 cursor-pointer rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
          >
            Hotovo
          </button>
        </div>
      </div>
    </div>
  );
}
