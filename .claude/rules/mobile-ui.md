---

paths:

- "src/ui/**"
- "src/input/**"
- "src/audio/**"
- "src/store/**"

---

# Pravidla pro UI, vstupy, audio a store

- **Oddělení od 3D:** V `src/ui/` jsou zakázané importy `three` a `@dimforge/rapier3d-compat`. Komunikace probíhá výhradně přes `useGameStore` a `InputManager`.
- **Zustand výkon:** V React komponentách odebírej jen atomické selektory (`useGameStore((s) => s.speedKmh)`), nikdy celý objekt storu.
- **Dotykové ovládání:** Používej výhradně **Pointer Events** (`onPointerDown`, `onPointerUp`, `onPointerCancel`, `onPointerLeave`) s mapou `Map<pointerId, Action>`. `pointercancel` musí vždy uvolnit akci stejně jako `pointerup`. Tlačítka min. `48×48 px` a odstup od okraje displeje.
- **CSS ochrana mobilů:** Herní kontejner musí držet `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`, `overscroll-behavior: none` a jednotky `100dvh`.
- **iOS audio:** Odemkni audio až uvnitř uživatelského gesta a nastav `navigator.audioSession.type = 'playback'` (s kontrolou podpory). Pozastav/ztlum při skrytí záložky.
- **iOS úložiště (ITP):** Počítej se 7denním mazáním v Safari — používej helpery v `src/store/saveStorage.ts` (`requestPersistentStorage`, export/import zálohy).
