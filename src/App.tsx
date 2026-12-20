import { useEffect, useRef, useState } from 'react';
import { AudioManager } from './audio/AudioManager';
import { InputManager } from './input/InputManager';
import { GameEngine } from './render/GameEngine';
import { useGameStore } from './store/gameStore';
import { requestPersistentStorage } from './store/saveStorage';
import { HudOverlay } from './ui/HudOverlay';
import { OrientationGuard } from './ui/OrientationGuard';
import { TouchControls } from './ui/TouchControls';

export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [inputManager, setInputManager] = useState<InputManager | null>(null);
  const audioManagerRef = useRef<AudioManager | null>(null);

  const phase = useGameStore((s) => s.phase);
  const muted = useGameStore((s) => s.muted);
  const startRace = useGameStore((s) => s.startRace);

  useEffect(() => {
    audioManagerRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let disposed = false;
    const input = new InputManager();
    const audio = new AudioManager();
    audio.setMuted(useGameStore.getState().muted);
    audioManagerRef.current = audio;
    setInputManager(input);

    const engine = new GameEngine(host, input);
    void engine.init().then(() => {
      if (disposed) {
        engine.dispose();
      }
    });

    return () => {
      disposed = true;
      engine.dispose();
      input.dispose();
      audio.dispose();
      audioManagerRef.current = null;
      setInputManager(null);
    };
  }, []);

  const handleStart = () => {
    audioManagerRef.current?.unlock();
    void requestPersistentStorage();
    startRace();
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-950">
      <div ref={canvasHostRef} className="h-full w-full" />

      {phase === 'menu' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 p-6 backdrop-blur-xs">
          <h1 className="text-center text-4xl font-black tracking-tight text-white sm:text-5xl">
            Yo Mama's Broke
          </h1>
          <p className="mt-2 text-center text-sm text-slate-300">
            MVP skeleton · Three.js + Rapier 3D + 60 Hz headless simulace
          </p>
          <button
            type="button"
            onClick={handleStart}
            className="mt-6 min-h-12 rounded-2xl bg-emerald-500 px-8 text-base font-bold text-slate-950 shadow-lg transition hover:bg-emerald-400 active:scale-95"
          >
            Start
          </button>
        </div>
      )}

      <HudOverlay />
      {inputManager && <TouchControls inputManager={inputManager} />}
      <OrientationGuard />
    </div>
  );
}
