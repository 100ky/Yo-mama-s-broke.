import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';

const PORTRAIT_QUERY = '(orientation: portrait) and (pointer: coarse)';

export function OrientationGuard() {
  const [isMobilePortrait, setIsMobilePortrait] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia(PORTRAIT_QUERY).matches
      : false,
  );

  useEffect(() => {
    const media = window.matchMedia(PORTRAIT_QUERY);
    const update = () => {
      setIsMobilePortrait(media.matches);
      // The clock must not run while the notice covers the race
      const { phase, togglePause } = useGameStore.getState();
      if (media.matches && phase === 'racing') togglePause();
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  if (!isMobilePortrait) return null;

  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
      <p className="text-2xl font-bold text-white">Otoč telefon na šířku</p>
      <p className="mt-2 text-sm text-slate-300">
        Hra je navržená pro režim na šířku (landscape).
      </p>
    </div>
  );
}
