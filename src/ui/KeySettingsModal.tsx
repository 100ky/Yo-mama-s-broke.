import { useEffect, useState } from 'react';
import {
  CONTROL_ACTIONS,
  type ControlAction,
  formatKeyCode,
  type PlayerId,
} from '../input/keyBindings';
import { useGameStore } from '../store/gameStore';

interface KeySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ListeningTarget {
  player: PlayerId;
  action: ControlAction;
}

export function KeySettingsModal({ isOpen, onClose }: KeySettingsModalProps) {
  const keyBindings = useGameStore((s) => s.keyBindings);
  const bindControlKey = useGameStore((s) => s.bindControlKey);
  const resetKeyBindings = useGameStore((s) => s.resetKeyBindings);
  const [listening, setListening] = useState<ListeningTarget | null>(null);

  useEffect(() => {
    if (!isOpen) setListening(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (listening) {
        event.preventDefault();
        event.stopPropagation();
        if (event.code !== 'Escape') {
          bindControlKey(listening.player, listening.action, event.code);
        }
        setListening(null);
        return;
      }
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
  }, [isOpen, listening, bindControlKey, onClose]);

  if (!isOpen) return null;

  const players: readonly {
    id: PlayerId;
    title: string;
    accent: string;
  }[] = [
    { id: 1, title: 'Hráč 1', accent: 'text-red-400 border-red-500/40' },
    { id: 2, title: 'Hráč 2', accent: 'text-blue-400 border-blue-500/40' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nastavení kláves"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">Nastavení kláves</h2>
          <p className="text-xs text-slate-400">
            Klikni na klávesu a stiskni novou
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {players.map(({ id, title, accent }) => {
            const bindings = keyBindings[id - 1];
            return (
              <div
                key={id}
                className={`rounded-xl border bg-slate-950/60 p-3 ${accent}`}
              >
                <h3 className="mb-2 text-sm font-bold">{title}</h3>
                <div className="flex flex-col gap-2">
                  {CONTROL_ACTIONS.map(({ action, label }) => {
                    const isListening =
                      listening?.player === id && listening.action === action;
                    return (
                      <div
                        key={action}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-sm text-slate-200">{label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setListening(
                              isListening ? null : { player: id, action },
                            )
                          }
                          className={`min-h-9 min-w-28 cursor-pointer rounded-lg border px-2.5 font-sans text-xs font-bold transition-colors ${
                            isListening
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-600 bg-slate-800 text-white hover:bg-slate-700'
                          }`}
                        >
                          {isListening
                            ? 'Stiskni klávesu…'
                            : formatKeyCode(bindings[action])}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setListening(null);
              resetKeyBindings();
            }}
            className="min-h-11 cursor-pointer rounded-xl bg-slate-800 px-4 text-sm font-semibold text-slate-200 hover:bg-slate-700"
          >
            Výchozí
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
