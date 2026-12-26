import type { PointerEvent } from 'react';
import { useEffect, useRef } from 'react';
import type { InputManager, TouchAction } from '../input/InputManager';
import { useGameStore } from '../store/gameStore';

interface TouchControlsProps {
  inputManager: InputManager;
}

export function TouchControls({ inputManager }: TouchControlsProps) {
  const phase = useGameStore((s) => s.phase);
  const hasItem = useGameStore((s) => s.heldItem !== null);
  const activePointers = useRef<Map<number, TouchAction>>(new Map());

  // Buttons that disappear under a finger never get their pointerup, so let go
  // of them here. Otherwise the car would start the next race on its own.
  useEffect(() => {
    if (phase === 'racing') return;
    for (const action of activePointers.current.values()) {
      inputManager.setTouchAction(action, false);
    }
    activePointers.current.clear();
  }, [phase, inputManager]);

  if (phase !== 'racing') return null;

  const bindAction = (action: TouchAction) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      activePointers.current.set(event.pointerId, action);
      inputManager.setTouchAction(action, true);
    },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
      const prev = activePointers.current.get(event.pointerId);
      if (prev) {
        activePointers.current.delete(event.pointerId);
        inputManager.setTouchAction(prev, false);
      }
    },
    onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => {
      const prev = activePointers.current.get(event.pointerId);
      if (prev) {
        activePointers.current.delete(event.pointerId);
        inputManager.setTouchAction(prev, false);
      }
    },
  });

  const baseButton =
    'flex h-14 w-14 select-none items-center justify-center rounded-2xl border border-white/20 bg-slate-900/65 text-sm font-bold text-white backdrop-blur-xs active:bg-sky-500/80';

  return (
    <div className="p-safe pointer-events-none absolute inset-x-0 bottom-0 hidden items-end justify-between pointer-coarse:flex">
      <div className="pointer-events-auto flex gap-3">
        <button type="button" className={baseButton} {...bindAction('left')}>
          ◀
        </button>
        <button type="button" className={baseButton} {...bindAction('right')}>
          ▶
        </button>
      </div>

      <div className="pointer-events-auto flex gap-3">
        <button
          type="button"
          className={`${baseButton} text-[11px] ${
            hasItem
              ? 'border-amber-300 bg-amber-500/80 text-slate-950'
              : 'border-white/15 opacity-55'
          }`}
          {...bindAction('item')}
        >
          ZBRAŇ
        </button>
        <button
          type="button"
          className={`${baseButton} border-amber-400/40 text-xs`}
          {...bindAction('drift')}
        >
          DRIFT
        </button>
        <button
          type="button"
          className={`${baseButton} border-rose-400/40 text-xs`}
          {...bindAction('brake')}
        >
          BRZ
        </button>
        <button
          type="button"
          className={`${baseButton} border-emerald-400/40 text-xs`}
          {...bindAction('gas')}
        >
          PLYN
        </button>
      </div>
    </div>
  );
}
