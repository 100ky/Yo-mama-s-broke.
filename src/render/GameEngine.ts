import type Stats from 'stats-gl';
import * as THREE from 'three';
import type { AudioManager } from '../audio/AudioManager';
import type { InputManager } from '../input/InputManager';
import { getStandings } from '../sim/standings';
import type { TrackDefinition } from '../sim/track';
import {
  FIXED_DT,
  MAX_FRAME_DT,
  PLACING_TICKS,
  WINDING_TICKS,
  type WorldSnapshot,
} from '../sim/types';
import { useGameStore } from '../store/gameStore';
import { ChaseCamera } from './ChaseCamera';
import { Stage } from './Stage';

const TELEMETRY_INTERVAL_MS = 100;
const SHADOW_MAP_SIZE = 1024;
const SHADOW_HALF_EXTENT = 42;
const SHADOW_TEXEL = (SHADOW_HALF_EXTENT * 2) / SHADOW_MAP_SIZE;
/** The shadow map is centred this far ahead of the car, where players look. */
const SHADOW_LEAD = 22;
/** High enough above the furniture, steep enough to keep the start sunlit. */
const SUN_OFFSET = new THREE.Vector3(72, 120, 30);
const CLEAR_HAZE = new THREE.Fog(0xd2b98e, 60, 420);
const MAX_DPR_TOUCH = 1.5;
const MAX_DPR_DESKTOP = 2.0;
const DPR_STEPS = [0.6, 0.72, 0.85, 1.0, 1.25, 1.5, 2.0] as const;
const QUALITY_DOWNGRADE_MS = 1000;
const QUALITY_UPGRADE_MS = 4000;
const QUALITY_WARMUP_MS = 1500;
const SOFTWARE_GPU_PATTERN = /swiftshader|llvmpipe|software|basic render|warp/i;

/** Detects CPU-emulated WebGL rasterizers without keeping a second context alive. */
function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER),
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return SOFTWARE_GPU_PATTERN.test(renderer);
  } catch {
    return false;
  }
}

/** Forces shaders to recompile when shadow maps are toggled on/off. */
function markMaterialNeedsUpdate(object: THREE.Object3D): void {
  if (!(object instanceof THREE.Mesh)) return;
  const { material } = object;
  if (Array.isArray(material)) {
    for (const item of material) {
      item.needsUpdate = true;
    }
  } else {
    material.needsUpdate = true;
  }
}

/** Phones are wider than 768 px in landscape, so the pointer tells them apart. */
function readMaxDpr(): number {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  return Math.min(
    window.devicePixelRatio,
    isTouch ? MAX_DPR_TOUCH : MAX_DPR_DESKTOP,
  );
}

export class GameEngine {
  private readonly host: HTMLElement;
  private readonly inputManager: InputManager;
  private readonly audio: AudioManager;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly chase: ChaseCamera;
  private readonly secondChase: ChaseCamera;
  /** The background has the same colour, so walls far away melt into it. */
  private readonly haze = CLEAR_HAZE.clone();
  private readonly sunLight: THREE.DirectionalLight;
  private stage: Stage;
  private pickedTrack: TrackDefinition | null = null;
  private racers = useGameStore.getState().racers;
  private upgrades = useGameStore.getState().upgrades;

  // Pre-allocated scratch vectors to avoid per-frame GC allocations
  private readonly shadowFocus = new THREE.Vector3();
  /** World directions of the shadow map's horizontal and vertical axis. */
  private readonly shadowRight = new THREE.Vector3(0, 1, 0)
    .cross(SUN_OFFSET)
    .normalize();
  private readonly shadowUp = SUN_OFFSET.clone()
    .cross(this.shadowRight)
    .normalize();

  private stats: Stats | null = null;
  private rafId: number | null = null;
  private lastFrameTimeMs = 0;
  private accumulator = 0;
  private lastTelemetryMs = 0;
  private shownCountdown = 0;
  private shownItem: string | null = null;
  private shownDamage = 0;
  private shownHp = 0;
  private shownP2Item: string | null = null;
  private shownP2Damage = 0;
  private shownP2Hp = 0;
  private raceId = 0;
  private reportedLaps = 0;
  private reportedSecondLaps = 0;
  private reportedFinishers = 0;
  private checkpointLeaderId: string | null = null;
  private readonly rescuedCarIds = new Set<string>();
  private prevPhase = useGameStore.getState().phase;
  private frameTimeAvgMs = 16.67;
  private currentDpr = 1;
  private maxDpr = 1.5;
  private readonly isSoftwareGpu: boolean;
  /** 0 = shadows every frame, 1 = every 2nd frame (single view), 2 = off. */
  private qualityTier: 0 | 1 | 2;
  private shadowsEnabled: boolean;
  private frameCount = 0;
  private lastQualityChangeMs = 0;
  private warmupUntilMs = 0;
  private initialized = false;
  private disposed = false;

  private readonly handleResize: () => void;
  private readonly handleVisibilityChange: () => void;

  constructor(
    host: HTMLElement,
    inputManager: InputManager,
    audio: AudioManager,
  ) {
    this.host = host;
    this.inputManager = inputManager;
    this.audio = audio;

    this.maxDpr = readMaxDpr();
    this.isSoftwareGpu = detectSoftwareWebGL();
    this.shadowsEnabled = !this.isSoftwareGpu;
    this.qualityTier = this.isSoftwareGpu ? 2 : 0;
    this.currentDpr = this.isSoftwareGpu
      ? Math.min(this.maxDpr, 0.7)
      : this.maxDpr;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGpu,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(host.clientWidth, host.clientHeight);
    this.renderer.shadowMap.enabled = this.shadowsEnabled;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.haze.color;
    this.scene.fog = this.haze;

    const aspect = host.clientWidth / Math.max(1, host.clientHeight);
    this.chase = new ChaseCamera(aspect);
    this.secondChase = new ChaseCamera(aspect);

    const hemiLight = new THREE.HemisphereLight(0xfff1d8, 0xc49a6c, 1.75);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe3b5, 2.2);
    this.sunLight.position.copy(SUN_OFFSET);
    this.sunLight.castShadow = this.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 200;
    this.sunLight.shadow.camera.left = -SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.right = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.top = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.bottom = -SHADOW_HALF_EXTENT;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.stage = this.createStage();

    this.handleResize = () => {
      const width = this.host.clientWidth;
      const height = Math.max(1, this.host.clientHeight);
      const maxDpr = readMaxDpr();
      // Full quality follows the window to a sharper monitor, a lowered DPR stays
      this.currentDpr =
        this.qualityTier === 0 &&
        !this.isSoftwareGpu &&
        this.currentDpr === this.maxDpr
          ? maxDpr
          : Math.min(this.currentDpr, maxDpr);
      this.maxDpr = maxDpr;
      this.renderer.setPixelRatio(this.currentDpr);
      this.renderer.setSize(width, height);
      this.setCameraAspect(this.chase.camera, width / height);
      this.setCameraAspect(this.secondChase.camera, width / height);
    };

    this.handleVisibilityChange = () => {
      if (document.hidden) {
        this.stopLoop();
        // Nobody should come back to a race that is already moving
        const { phase, togglePause } = useGameStore.getState();
        if (phase === 'racing') togglePause();
      } else if (this.initialized && !this.disposed) {
        this.lastFrameTimeMs = performance.now();
        this.warmupUntilMs = this.lastFrameTimeMs + QUALITY_WARMUP_MS;
        this.startLoop();
      }
    };

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  /** Builds the picked track; the race on it can start a moment later. */
  private createStage(): Stage {
    const { track, racers, upgrades } = useGameStore.getState();
    const stage = new Stage(track, racers, upgrades);
    this.scene.add(stage.root);
    this.haze.color.copy(CLEAR_HAZE.color);
    this.haze.near = CLEAR_HAZE.near;
    this.haze.far = CLEAR_HAZE.far;
    this.chase.cut();
    this.secondChase.cut();
    this.warmupUntilMs = performance.now() + QUALITY_WARMUP_MS;
    if (this.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    return stage;
  }

  async init(): Promise<void> {
    await this.stage.init();
    if (this.disposed) return;

    if (import.meta.env.DEV) {
      void this.initDevStats();
    }

    this.initialized = true;
    this.lastFrameTimeMs = performance.now();
    this.lastTelemetryMs = this.lastFrameTimeMs;
    this.warmupUntilMs = this.lastFrameTimeMs + QUALITY_WARMUP_MS;
    this.startLoop();
  }

  private async initDevStats(): Promise<void> {
    try {
      const { default: StatsClass } = await import('stats-gl');
      if (this.disposed) return;
      const stats = new StatsClass({ trackGPU: false, horizontal: true });
      await stats.init(this.renderer);
      if (this.disposed) {
        stats.dispose();
        return;
      }
      stats.dom.style.position = 'absolute';
      stats.dom.style.top = '45%';
      stats.dom.style.left = '12px';
      stats.dom.style.pointerEvents = 'none';
      this.host.appendChild(stats.dom);
      this.stats = stats;
    } catch {
      // Optional dev overlay; never break rendering if unavailable
    }
  }

  private startLoop(): void {
    if (this.rafId !== null || this.disposed) return;
    const tick = (nowMs: number) => {
      if (this.disposed) return;
      this.rafId = window.requestAnimationFrame(tick);
      this.renderFrame(nowMs);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private renderFrame(nowMs: number): void {
    const rawDtSec = Math.max(0, (nowMs - this.lastFrameTimeMs) / 1000);
    this.lastFrameTimeMs = nowMs;

    // Track rolling frame time for hysteresis-gated adaptive quality
    const rawFrameMs = rawDtSec * 1000;
    if (rawFrameMs > 0 && rawFrameMs < 200) {
      this.frameTimeAvgMs = this.frameTimeAvgMs * 0.92 + rawFrameMs * 0.08;
      this.adaptQuality(nowMs);
    }
    this.frameCount += 1;

    const {
      phase,
      raceId,
      racers,
      upgrades,
      track,
      playerCount,
      keyBindings,
      lastPickedPlayer,
    } = useGameStore.getState();
    this.inputManager.setBindings(keyBindings);
    const clampedDt = Math.min(rawDtSec, MAX_FRAME_DT);

    if (track !== this.stage.definition) {
      // Building a stage blocks the page, so the menu shows the pick first
      const isShown = track === this.pickedTrack;
      this.pickedTrack = track;
      if (!isShown) return;
      this.upgrades = upgrades;
      this.stage.dispose();
      this.stage = this.createStage();
      this.chase.showTrack();
      void this.stage.init();
    } else if (upgrades !== this.upgrades) {
      this.upgrades = upgrades;
      this.stage.dispose();
      this.stage = this.createStage();
      void this.stage.init();
    }
    if (racers !== this.racers) {
      const nextSlotKey = racers.map(({ id }) => id).join(',');
      this.racers = racers;
      if (nextSlotKey !== this.stage.slotKey) {
        this.stage.dispose();
        this.stage = this.createStage();
        this.chase.showToy();
        void this.stage.init();
      } else {
        this.stage.lineUp(racers);
        this.chase.showToy();
      }
    }
    const { stage } = this;
    if (!stage.isReady) return;

    if (phase === 'building' && this.prevPhase !== 'building') {
      this.chase.showTrack();
    }
    this.prevPhase = phase;

    if (raceId !== this.raceId) {
      this.raceId = raceId;
      stage.restart();
      this.accumulator = 0;
      this.reportedLaps = 0;
      this.reportedSecondLaps = 0;
      this.reportedFinishers = 0;
      this.checkpointLeaderId = null;
      this.rescuedCarIds.clear();
      this.chase.cut();
      this.secondChase.cut();
    }

    // The race goes on behind the results
    if (phase === 'racing' || phase === 'finished') {
      this.accumulator += clampedDt;
      while (this.accumulator >= FIXED_DT) {
        const inputs = this.inputManager.sampleCommands(
          stage.session.getTick(),
          playerCount,
        );
        const stepSnapshot = stage.session.step(inputs);
        this.trackRoundBonuses(stepSnapshot);
        this.audio.playTick(stepSnapshot);
        this.accumulator -= FIXED_DT;
      }
    }

    const width = this.host.clientWidth;
    const height = Math.max(2, this.host.clientHeight);
    const snapshot = stage.session.getCurrentSnapshot();
    const { player, secondPlayer } = stage;
    const isTourPhase = phase === 'menu' || phase === 'building';
    const isSplit =
      !isTourPhase &&
      secondPlayer !== undefined &&
      snapshot.race.countdownTicks <= WINDING_TICKS;

    if (isSplit) {
      stage.sync(this.accumulator / FIXED_DT, clampedDt);
      const bottomHeight = Math.floor(height / 2);
      const topHeight = height - bottomHeight;
      this.renderer.setScissorTest(true);

      this.setCameraAspect(this.chase.camera, width / Math.max(1, topHeight));
      this.chase.follow(
        player,
        clampedDt,
        snapshot.cars[stage.playerIndex].isBoosting,
      );
      if (this.shadowsEnabled) {
        this.shadowFocus
          .copy(player.forward)
          .setY(0)
          .multiplyScalar(SHADOW_LEAD)
          .add(player.root.position);
        this.aimSun(this.shadowFocus);
        this.renderer.shadowMap.needsUpdate = true;
      } else {
        this.renderer.shadowMap.needsUpdate = false;
      }
      stage.adaptToCamera(
        clampedDt,
        this.chase.camera.position,
        this.haze,
        CLEAR_HAZE,
      );
      this.renderer.setViewport(0, bottomHeight, width, topHeight);
      this.renderer.setScissor(0, bottomHeight, width, topHeight);
      this.renderer.render(this.scene, this.chase.camera);

      this.setCameraAspect(
        this.secondChase.camera,
        width / Math.max(1, bottomHeight),
      );
      const secondIdx = stage.playerIndices[1];
      this.secondChase.follow(
        secondPlayer,
        clampedDt,
        secondIdx !== undefined ? snapshot.cars[secondIdx].isBoosting : false,
      );
      if (this.shadowsEnabled) {
        this.shadowFocus
          .copy(secondPlayer.forward)
          .setY(0)
          .multiplyScalar(SHADOW_LEAD)
          .add(secondPlayer.root.position);
        this.aimSun(this.shadowFocus);
        this.renderer.shadowMap.needsUpdate = true;
      } else {
        this.renderer.shadowMap.needsUpdate = false;
      }
      // Pass dt = 0 so room animations do not advance twice per frame
      stage.adaptToCamera(
        0,
        this.secondChase.camera.position,
        this.haze,
        CLEAR_HAZE,
      );
      this.renderer.setViewport(0, 0, width, bottomHeight);
      this.renderer.setScissor(0, 0, width, bottomHeight);
      this.renderer.render(this.scene, this.secondChase.camera);
    } else {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, width, height);
      this.setCameraAspect(this.chase.camera, width / height);
      if (isTourPhase) {
        this.chase.tour(stage.track, stage.portrait, clampedDt);
        stage.present(
          phase === 'menu' && this.chase.isAtChildren,
          clampedDt,
          lastPickedPlayer,
        );
        this.chase.camera.getWorldDirection(this.shadowFocus);
        this.shadowFocus
          .multiplyScalar(SHADOW_LEAD)
          .add(this.chase.camera.position);
      } else {
        stage.sync(this.accumulator / FIXED_DT, clampedDt);
        if (snapshot.race.countdownTicks > WINDING_TICKS) {
          const ticks = snapshot.tick + this.accumulator / FIXED_DT;
          this.chase.intro(stage.track, ticks / PLACING_TICKS);
        } else {
          this.chase.follow(
            player,
            clampedDt,
            snapshot.cars[stage.playerIndex].isBoosting,
          );
        }
        this.shadowFocus
          .copy(player.forward)
          .setY(0)
          .multiplyScalar(SHADOW_LEAD)
          .add(player.root.position);
      }
      const updateShadow =
        this.shadowsEnabled &&
        (this.qualityTier === 0 || this.frameCount % 2 === 0);
      if (updateShadow) {
        this.aimSun(this.shadowFocus);
        this.renderer.shadowMap.needsUpdate = true;
      } else {
        this.renderer.shadowMap.needsUpdate = false;
      }
      stage.adaptToCamera(
        clampedDt,
        this.chase.camera.position,
        this.haze,
        CLEAR_HAZE,
      );
      this.renderer.render(this.scene, this.chase.camera);
    }

    this.reportRace(nowMs, snapshot);
    this.stats?.update();
  }

  private adaptQuality(nowMs: number): void {
    if (nowMs < this.warmupUntilMs) return;

    if (
      this.frameTimeAvgMs > 22 &&
      nowMs - this.lastQualityChangeMs >= QUALITY_DOWNGRADE_MS
    ) {
      let changed = false;
      if (this.currentDpr > 1.01) {
        let next = 1.0;
        for (const step of DPR_STEPS) {
          if (step < this.currentDpr - 0.01) next = step;
        }
        changed = this.applyDpr(Math.max(1.0, next));
      } else if (this.qualityTier === 0 && this.frameTimeAvgMs > 24) {
        this.qualityTier = 1;
        changed = true;
      } else if (this.currentDpr > 0.73) {
        let next = 0.72;
        for (const step of DPR_STEPS) {
          if (step < this.currentDpr - 0.01) next = step;
        }
        changed = this.applyDpr(Math.max(0.72, next));
      } else if (this.qualityTier < 2 && this.frameTimeAvgMs > 30) {
        this.qualityTier = 2;
        this.setShadowsEnabled(false);
        changed = true;
      } else if (this.currentDpr > 0.61 && this.frameTimeAvgMs > 28) {
        changed = this.applyDpr(0.6);
      }
      if (changed) this.lastQualityChangeMs = nowMs;
      return;
    }

    if (
      !this.isSoftwareGpu &&
      this.frameTimeAvgMs < 13.5 &&
      nowMs - this.lastQualityChangeMs >= QUALITY_UPGRADE_MS
    ) {
      let changed = false;
      const baseMax = Math.min(1.0, this.maxDpr);
      if (this.currentDpr < 0.71) {
        changed = this.applyDpr(Math.min(0.72, this.maxDpr));
      } else if (this.qualityTier === 2) {
        this.qualityTier = 1;
        this.setShadowsEnabled(true);
        changed = true;
      } else if (this.currentDpr < baseMax - 0.01) {
        let next = baseMax;
        for (const step of DPR_STEPS) {
          if (step > this.currentDpr + 0.01) {
            next = Math.min(baseMax, step);
            break;
          }
        }
        changed = this.applyDpr(next);
      } else if (this.qualityTier === 1) {
        this.qualityTier = 0;
        changed = true;
      } else if (this.currentDpr < this.maxDpr - 0.01) {
        let next = this.maxDpr;
        for (const step of DPR_STEPS) {
          if (step > this.currentDpr + 0.01) {
            next = Math.min(this.maxDpr, step);
            break;
          }
        }
        changed = this.applyDpr(next);
      }
      if (changed) this.lastQualityChangeMs = nowMs;
    }
  }

  private applyDpr(next: number): boolean {
    if (Math.abs(next - this.currentDpr) <= 0.005) return false;
    this.currentDpr = next;
    this.renderer.setPixelRatio(next);
    return true;
  }

  private setShadowsEnabled(enabled: boolean): void {
    if (this.shadowsEnabled === enabled) return;
    this.shadowsEnabled = enabled;
    this.sunLight.castShadow = enabled;
    this.renderer.shadowMap.enabled = enabled;
    this.renderer.shadowMap.needsUpdate = enabled;
    this.scene.traverse(markMaterialNeedsUpdate);
  }

  private setCameraAspect(
    camera: THREE.PerspectiveCamera,
    aspect: number,
  ): void {
    if (Math.abs(camera.aspect - aspect) <= 1e-4) return;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  /**
   * Points the shadow camera at the focus, moving it by whole shadow map texels.
   * Otherwise the edges of static shadows shimmer while driving.
   */
  private aimSun(focus: THREE.Vector3): void {
    const { target } = this.sunLight;
    const right = focus.dot(this.shadowRight);
    const up = focus.dot(this.shadowUp);
    target.position
      .copy(focus)
      .addScaledVector(
        this.shadowRight,
        Math.round(right / SHADOW_TEXEL) * SHADOW_TEXEL - right,
      )
      .addScaledVector(
        this.shadowUp,
        Math.round(up / SHADOW_TEXEL) * SHADOW_TEXEL - up,
      );
    target.updateMatrixWorld();
    this.sunLight.position.copy(target.position).add(SUN_OFFSET);
  }

  private trackRoundBonuses(snapshot: WorldSnapshot): void {
    if (snapshot.race.countdownTicks > 0) return;
    const halfLap = this.stage.track.length * 0.5;
    for (const car of snapshot.cars) {
      if (car.isHeld) {
        this.rescuedCarIds.add(car.id);
      }
      if (this.checkpointLeaderId === null && car.progress >= halfLap) {
        this.checkpointLeaderId = car.id;
      }
    }
  }

  /** Laps, results and the countdown go out at once, the rest at 10 Hz. */
  private reportRace(nowMs: number, snapshot: WorldSnapshot): void {
    const store = useGameStore.getState();
    const { race, cars } = snapshot;
    const car = cars[this.stage.playerIndex];
    const { lapTimesMs } = car;
    const secondIndex = this.stage.playerIndices[1];
    const secondCar = secondIndex === undefined ? undefined : cars[secondIndex];

    if (lapTimesMs.length > this.reportedLaps) {
      store.completeLap(lapTimesMs[this.reportedLaps], 1);
      this.reportedLaps += 1;
    }
    if (secondCar && secondCar.lapTimesMs.length > this.reportedSecondLaps) {
      store.completeLap(secondCar.lapTimesMs[this.reportedSecondLaps], 2);
      this.reportedSecondLaps += 1;
    }

    // The results open once all human players have finished and grow as bots arrive
    const allHumansFinished =
      this.reportedLaps >= race.totalLaps &&
      (!secondCar || this.reportedSecondLaps >= race.totalLaps);
    if (allHumansFinished) {
      let finishers = 0;
      for (const other of cars) {
        if (other.lapTimesMs.length >= race.totalLaps) finishers += 1;
      }
      if (finishers !== this.reportedFinishers) {
        this.reportedFinishers = finishers;
        store.finishRace(getStandings(snapshot), {
          checkpointLeaderId: this.checkpointLeaderId,
          rescuedCarIds: [...this.rescuedCarIds],
        });
      }
    }

    const countdown = Math.ceil(race.countdownTicks * FIXED_DT);
    const p2Item = secondCar?.heldItem ?? null;
    const p2Damage = secondCar?.damageMask ?? 0;
    const p2Hp = secondCar?.hp ?? 0;
    const urgentChange =
      countdown !== this.shownCountdown ||
      car.heldItem !== this.shownItem ||
      car.damageMask !== this.shownDamage ||
      car.hp !== this.shownHp ||
      p2Item !== this.shownP2Item ||
      p2Damage !== this.shownP2Damage ||
      p2Hp !== this.shownP2Hp;
    if (nowMs - this.lastTelemetryMs < TELEMETRY_INTERVAL_MS && !urgentChange) {
      return;
    }
    this.lastTelemetryMs = nowMs;
    this.shownCountdown = countdown;
    this.shownItem = car.heldItem;
    this.shownDamage = car.damageMask;
    this.shownHp = car.hp;
    this.shownP2Item = p2Item;
    this.shownP2Damage = p2Damage;
    this.shownP2Hp = p2Hp;

    let lapTimeMs = race.timeMs;
    for (const lapMs of lapTimesMs) {
      lapTimeMs -= lapMs;
    }
    let p2LapTimeMs = race.timeMs;
    if (secondCar) {
      for (const lapMs of secondCar.lapTimesMs) {
        p2LapTimeMs -= lapMs;
      }
    }
    store.setTelemetry({
      speedKmh: Math.round(car.speed * 3.6),
      isDrifting: car.isDrifting,
      fps: Math.round(1000 / Math.max(1, this.frameTimeAvgMs)),
      countdown,
      lapTimeMs,
      place: car.place,
      isWrongWay: car.isWrongWay,
      heldItem: car.heldItem,
      isBoosting: car.isBoosting,
      damageMask: car.damageMask,
      hp: car.hp,
      maxHp: car.maxHp,
      wear: car.wear,
      ...(secondCar && {
        p2SpeedKmh: Math.round(secondCar.speed * 3.6),
        p2IsDrifting: secondCar.isDrifting,
        p2LapTimeMs,
        p2Place: secondCar.place,
        p2IsWrongWay: secondCar.isWrongWay,
        p2HeldItem: secondCar.heldItem,
        p2IsBoosting: secondCar.isBoosting,
        p2DamageMask: secondCar.damageMask,
        p2Hp: secondCar.hp,
        p2MaxHp: secondCar.maxHp,
        p2Wear: secondCar.wear,
      }),
    });
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop();
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange,
    );

    if (this.stats) {
      this.stats.dom.remove();
      this.stats.dispose();
      this.stats = null;
    }

    this.stage.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
