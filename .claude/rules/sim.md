---

paths:

- "src/sim/**"
- "src/session/**"

---

# Pravidla pro simulaci a session vrstvu

- **Headless čistota:** V `src/sim/` jsou přísně zakázané importy `three`, `react`, `window`, `document` a jakékoli DOM API. Simulace musí běžet přímo v Node.js pod Vitestem.
- **Pevný časový krok:** Vždy používej `FIXED_DT = 1 / 60` (`src/sim/types.ts`), nikdy proměnný frame `deltaTime`.
- **Hybridní arkádová fyzika (Rapier):** Vozidlo reprezentuje 1 dynamická koule/kapsle s uzamčenou X/Z rotací + 1 svislý raycast k vozovce. Nevsazuj logiku na 4kolový pružinový `RaycastVehicle`.
- **Determinismus:** Pro herní náhodu používej `createPrng(seed)` z `src/sim/prng.ts` místo `Math.random()`.
- **Kompaktní kontrakty:** Všechny vstupy jdou přes `InputCommand`, výstupem je čistý `WorldSnapshot`. Odpadávající díly reprezentuj daty/bitmaskou, fyziku trosek simuluj jen lokálně v render vrstvě.
- **Paměť:** Každou instanci `SimulationWorld` uvolni přes `.dispose()` (`world.free()`).
- **Testy:** Novou herní mechaniku nebo úpravu driftu pokryj headless testem v `src/sim/*.test.ts`.
