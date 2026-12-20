# AGENTS.md — Yo Mama's Broke

Krátký průvodce architekturou a pravidly spolupráce pro AI agenty (Claude / Gemini). Detailní výzkum je v [Architektura 3D Webové Závodní Hry.md](Architektura%203D%20Webov%C3%A9%20Z%C3%A1vodn%C3%AD%20Hry.md).

## Stack (zamčený pro MVP)

- **Build / TS / testy / lint:** `vite@8`, `typescript@7` (`tsc --noEmit`), `vitest@5` (headless Node), `@biomejs/biome@2`
- **3D renderer:** čistý imperativní `three@0.187.0` + `@types/three@0.187.0` (přesný pin bez `^`), **WebGL 2 (`WebGLRenderer`)**
- **Fyzika:** hybridní arkádový model nad `@dimforge/rapier3d-compat@0.21.0` (koule/kapsle s uzamčenou X/Z rotací + 1 raycast dolů + vlastní arkádový drift v TS)
- **2D UI:** `react@19` + `tailwindcss@4` (overlay nad `<canvas>`)
- **Most 3D ↔ UI:** `zustand@5` (3D smyčka používá `.getState()`, HUD odebírá jen atomické selektory ~10 Hz)
- **Audio:** `howler@2` + `navigator.audioSession.type = 'playback'` pro iOS Safari
- **Asset pipeline:** `@gltf-transform/cli` (Meshopt + WebP; u modulárních aut vždy `--flatten false --join false`)
- **Hosting (0 Kč):** Cloudflare Pages / Workers Static Assets (+ mirror itch.io). Fáze 2 MP: `partyserver` + `partysocket` nebo `colyseus@0.18` + `@colyseus/sdk`. **Nikdy** nepoužívat vypnutý `partykit` ani archivovaný `colyseus.js`.

## Příkazy

- `npm run dev` — spustí Vite dev server
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — `biome check .`
- `npm run format` — `biome check --write .`
- `npm run test` — `vitest run` (headless testy simulace)
- `npm run build` — produkční build do `dist/`
- `npm run check` — **povinná brána** před commitem / odevzdáním (`biome` + `tsc` + `vitest` + `vite build`)
- `npm run assets:optimize` — hromadná optimalizace `.glb` z `raw/` do `public/models/`

## Architektonické hranice

- `src/sim/` — **ZÁKAZ** importů `three`, `react`, `window`, `document`. Pevný krok `FIXED_DT = 1 / 60`, deterministické PRNG (`prng.ts`), musí běžet headless ve Vitestu.
- `src/session/` — abstrakce `SessionDriver` (`LocalSession` MVP, budoucí `NetworkSession`).
- `src/render/` — imperativní Three.js. **Zákaz** `THREE.Clock` (použij `performance.now()`) a odstraněného `PCFSoftShadowMap` (použij `PCFShadowMap`). Žádné alokace (`new THREE.Vector3()`) v render smyčce. DPR strop `1.5` mobil / `2.0` desktop, cíl ≤ 100 draw calls, rekurzivní `.dispose()`, měřítko `(1, 1, 1)` v celé hierarchii modulárních aut kvůli `scene.attach()`.
- `src/input/` — sjednocený vstup (klávesnice, dotyk, budoucí gamepad) do čistého `InputCommand`.
- `src/audio/` — Howler.js, odemčení na první uživatelské gesto, pauza při `visibilitychange`.
- `src/store/` — `gameStore.ts` (Zustand v5) + `saveStorage.ts` (export/import zálohy proti iOS ITP 7dennímu mazání).
- `src/ui/` — čistý React + Tailwind overlay. **Zákaz** importů `three` a Rapieru. Dotykové prvky přes `PointerEvents` + `pointercancel` + `touch-action: none`.
- `public/models/` — pouze optimalizované `.glb` prošlé skriptem `npm run assets:optimize`.

## Spolupráce (`100ky` & `theshamot`, flexibilní vlastnictví)

1. **Na začátku každé práce přečti OBA handoff soubory:** `docs/handoff/100ky.md` a `docs/handoff/theshamot.md`.
2. **Zapisuj výhradně do SVÉHO handoff souboru** (`docs/handoff/<tvuj-nick>.md`) — nikdy neupravuj soubor druhého.
3. **Krátké větve a časté mergování:** `feat/<ukol>` nebo `fix/<ukol>`, před startem `git pull --rebase origin main`, malé PR do `main`.
4. **Minimální rozsah změn:** upravuj jen soubory nutné pro aktuální úkol. Nerefaktoruj a nepřeformátovávej cizí složky mimo zadání.
5. **Sdílené kontrakty** (`src/sim/types.ts`, `src/store/gameStore.ts`, `src/session/SessionDriver.ts`, `package.json`, `src/App.tsx`): měň co nejmenším diffem a změnu zapiš do svého handoff souboru.
6. **Před odevzdáním vždy spusť `npm run check`** — úkol je hotový, až když vše projde bez chyb.

Další kontextová pravidla jsou v `.claude/rules/` (`sim.md`, `render.md`, `mobile-ui.md`).
