---

paths:

- "src/render/**"

---

# Pravidla pro 3D render vrstvu (Three.js `0.187.0`)

- **WebGL 2 základ:** Používej `THREE.WebGLRenderer` a vestavěné materiály bez `onBeforeCompile` GLSL hacků, aby zůstal snadný budoucí přechod na WebGPU.
- **Zakázaná / odstraněná API:** Nikdy nepoužívej `THREE.Clock` (místo něj `performance.now()`) ani `THREE.PCFSoftShadowMap` (odstraněno v r186; použij `THREE.PCFShadowMap`).
- **Mobilní rozpočty:**
  - Strop DPR: `Math.min(window.devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 2.0)` (mobil nepoznávej podle šířky okna, na šířku má přes 768 px) + adaptivní snižování při poklesu FPS.
  - Cíl: `≤ 100` draw calls, `≤ 65k` viditelných trojúhelníků, textury `≤ 1024 px` (ideálně paleta 256–512 px).
  - Bez stínů na `PointLight` (pouze `HemisphereLight` + 1 `DirectionalLight` s těsnou stínovou kamerou).
- **Bez GC pauz v loopu:** Nevytvářej `new THREE.Vector3()`, `new THREE.Quaternion()` ani pole v render smyčce — předalokuj pomocné objekty na instanci.
- **Modulární auta pro odpadávání dílů:** Všichni rodiče v hierarchii musí mít jednotné měřítko `(1, 1, 1)` (rozměry nastavuj v konstruktoru geometrie), aby `scene.attach()` fungovalo bez artefaktů.
- **Životní cyklus:** Pozastav smyčku při `document.visibilityState === 'hidden'`. V `dispose()` uvolni geometrie, materiály, textury i renderer.
- **Zákaz herní logiky:** Render pouze interpoluje mezi `prevSnapshot` a `currSnapshot` koeficientem `alpha`.
