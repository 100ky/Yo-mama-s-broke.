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
  /** The background has the same colour, so walls far away melt into it. */
  private readonly haze = CLEAR_HAZE.clone();
  private readonly sunLight: THREE.DirectionalLight;
  private stage: Stage;
  private pickedTrack: TrackDefinition | null = null;
  private racers = useGameStore.getState().racers;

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
  private raceId = 0;
  private reportedLaps = 0;
  private reportedFinishers = 0;
  private frameTimeAvgMs = 16.67;
  private currentDpr = 1;
  private maxDpr = 1.5;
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
    this.currentDpr = this.maxDpr;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(host.clientWidth, host.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.haze.color;
    this.scene.fog = this.haze;

    const aspect = host.clientWidth / Math.max(1, host.clientHeight);
    this.chase = new ChaseCamera(aspect);

    const hemiLight = new THREE.HemisphereLight(0xfff1d8, 0xc49a6c, 1.75);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe3b5, 2.2);
    this.sunLight.position.copy(SUN_OFFSET);
    this.sunLight.castShadow = true;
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
        this.currentDpr === this.maxDpr
          ? maxDpr
          : Math.min(this.currentDpr, maxDpr);
      this.maxDpr = maxDpr;
      this.renderer.setPixelRatio(this.currentDpr);
      this.renderer.setSize(width, height);
      const { camera } = this.chase;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    this.handleVisibilityChange = () => {
      if (document.hidden) {
        this.stopLoop();
        // Nobody should come back to a race that is already moving
        const { phase, togglePause } = useGameStore.getState();
        if (phase === 'racing') togglePause();
      } else if (this.initialized && !this.disposed) {
        this.lastFrameTimeMs = performance.now();
        this.startLoop();
      }
    };

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  /** Builds the picked track; the race on it can start a moment later. */
  private createStage(): Stage {
    const { track, racers } = useGameStore.getState();
    const stage = new Stage(track, racers);
    this.scene.add(stage.root);
    this.haze.color.copy(CLEAR_HAZE.color);
    this.haze.near = CLEAR_HAZE.near;
    this.haze.far = CLEAR_HAZE.far;
    this.chase.cut();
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

    // Track rolling frame time for adaptive DPR
    const rawFrameMs = rawDtSec * 1000;
    if (rawFrameMs > 0 && rawFrameMs < 200) {
      this.frameTimeAvgMs = this.frameTimeAvgMs * 0.92 + rawFrameMs * 0.08;
      if (this.frameTimeAvgMs > 20 && this.currentDpr > 1.0) {
        this.currentDpr = Math.max(1.0, this.currentDpr - 0.05);
        this.renderer.setPixelRatio(this.currentDpr);
      }
    }

    const { phase, raceId, racers, track } = useGameStore.getState();
    const clampedDt = Math.min(rawDtSec, MAX_FRAME_DT);

    if (track !== this.stage.definition) {
      // Building a stage blocks the page, so the menu shows the pick first
      const isShown = track === this.pickedTrack;
      this.pickedTrack = track;
      if (!isShown) return;
      this.stage.dispose();
      this.stage = this.createStage();
      this.chase.showTrack();
      void this.stage.init();
    }
    const { stage } = this;
    if (racers !== this.racers) {
      this.racers = racers;
      stage.lineUp(racers);
      this.chase.showToy();
    }
    if (!stage.isReady) return;

    if (raceId !== this.raceId) {
      this.raceId = raceId;
      stage.restart();
      this.accumulator = 0;
      this.reportedLaps = 0;
      this.reportedFinishers = 0;
      this.chase.cut();
    }

    // The race goes on behind the results
    if (phase === 'racing' || phase === 'finished') {
      this.accumulator += clampedDt;
      while (this.accumulator >= FIXED_DT) {
        const input = this.inputManager.sampleCommand(stage.session.getTick());
        this.audio.playTick(stage.session.step(input));
        this.accumulator -= FIXED_DT;
      }
    }

    const { player } = stage;
    if (phase === 'menu') {
      this.chase.tour(stage.track, stage.portrait, clampedDt);
      stage.present(this.chase.isAtChildren, clampedDt);
      this.chase.camera.getWorldDirection(this.shadowFocus);
      this.shadowFocus
        .multiplyScalar(SHADOW_LEAD)
        .add(this.chase.camera.position);
    } else {
      stage.sync(this.accumulator / FIXED_DT, clampedDt);
      const { tick, race } = stage.session.getCurrentSnapshot();
      if (race.countdownTicks > WINDING_TICKS) {
        const ticks = tick + this.accumulator / FIXED_DT;
        this.chase.intro(stage.track, ticks / PLACING_TICKS);
      } else {
        this.chase.follow(player, clampedDt);
      }
      this.shadowFocus
        .copy(player.forward)
        .setY(0)
        .multiplyScalar(SHADOW_LEAD)
        .add(player.root.position);
    }
    this.aimSun(this.shadowFocus);
    stage.adaptToCamera(
      clampedDt,
      this.chase.camera.position,
      this.haze,
      CLEAR_HAZE,
    );
    this.reportRace(nowMs, stage.session.getCurrentSnapshot());

    this.renderer.render(this.scene, this.chase.camera);
    this.stats?.update();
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

  /** Laps, results and the countdown go out at once, the rest at 10 Hz. */
  private reportRace(nowMs: number, snapshot: WorldSnapshot): void {
    const store = useGameStore.getState();
    const { race, cars } = snapshot;
    const car = cars[this.stage.playerIndex];
    const { lapTimesMs } = car;

    if (lapTimesMs.length > this.reportedLaps) {
      store.completeLap(lapTimesMs[this.reportedLaps]);
      this.reportedLaps += 1;
    }

    // The results open after the player's last lap and grow as others arrive
    if (this.reportedLaps === race.totalLaps) {
      let finishers = 0;
      for (const other of cars) {
        if (other.lapTimesMs.length >= race.totalLaps) finishers += 1;
      }
      if (finishers !== this.reportedFinishers) {
        this.reportedFinishers = finishers;
        store.finishRace(getStandings(snapshot));
      }
    }

    const countdown = Math.ceil(race.countdownTicks * FIXED_DT);
    if (
      nowMs - this.lastTelemetryMs < TELEMETRY_INTERVAL_MS &&
      countdown === this.shownCountdown
    ) {
      return;
    }
    this.lastTelemetryMs = nowMs;
    this.shownCountdown = countdown;

    let lapTimeMs = race.timeMs;
    for (const lapMs of lapTimesMs) {
      lapTimeMs -= lapMs;
    }
    store.setTelemetry({
      speedKmh: Math.round(car.speed * 3.6),
      isDrifting: car.isDrifting,
      fps: Math.round(1000 / Math.max(1, this.frameTimeAvgMs)),
      countdown,
      lapTimeMs,
      place: car.place,
      isWrongWay: car.isWrongWay,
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
