# ADR 000: Základní stack a workflow spolupráce

- **Stav:** Přijato (2026-12-20)
- **Zdrojový výzkum:** [Architektura 3D Webové Závodní Hry.md](../../Architektura%203D%20Webov%C3%A9%20Z%C3%A1vodn%C3%AD%20Hry.md)

## Rozhodnutí

1. **Stack MVP (0 Kč provoz):**
   - Čistý imperativní `three@0.187.0` (exact pin) nad WebGL 2 (`WebGLRenderer`)
   - Hybridní arkádová fyzika nad `@dimforge/rapier3d-compat@0.21.0`
   - Oddělené 2D UI v `react@19` + `tailwindcss@4` propojené přes `zustand@5`
   - `howler@2` pro audio (s iOS `audioSession.type = 'playback'`)
   - `vite@8`, `typescript@7`, `vitest@5`, `@biomejs/biome@2`, `stats-gl`
   - Hosting: Cloudflare Pages / Workers Static Assets (+ mirror itch.io)
2. **Spolupráce ve dvou (`100ky` & `theshamot`):**
   - Flexibilní vlastnictví složek podle aktuálních úkolů.
   - Oddělené handoff soubory `docs/handoff/100ky.md` a `docs/handoff/theshamot.md` (každý čte oba, zapisuje jen do svého → žádné merge konflikty v dokumentaci).
   - Krátké větve (`feat/*`, `fix/*`), častý `git pull --rebase origin main`, malé PR do `main`.
   - Jednotné formátování přes Biome a konce řádků LF přes `.gitattributes`.
   - Povinná kontrola `npm run check` lokálně i v GitHub Actions CI.
