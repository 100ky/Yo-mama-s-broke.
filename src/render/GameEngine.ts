import type Stats from 'stats-gl';
import * as THREE from 'three';
import type { InputManager } from '../input/InputManager';
import { LocalSession } from '../session/LocalSession';
import type { SessionDriver } from '../session/SessionDriver';
import { FIXED_DT, MAX_FRAME_DT } from '../sim/types';
import { useGameStore } from '../store/gameStore';
import { CarVisualRig } from './CarVisualRig';

const TELEMETRY_INTERVAL_MS = 100;
const SHADOW_MAP_SIZE = 1024;
const SHADOW_HALF_EXTENT = 24;

function createCheckerTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#475569';
    const half = size / 2;
    ctx.fillRect(0, 0, half, half);
    ctx.fillRect(half, half, half, half);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(30, 30);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class GameEngine {
  private readonly host: HTMLElement;
  private readonly inputManager: InputManager;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly carRig: CarVisualRig;
  private readonly session: SessionDriver;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  // Pre-allocated scratch vectors to avoid per-frame GC allocations
  private readonly cameraTargetPos = new THREE.Vector3();
  private readonly cameraLookAt = new THREE.Vector3();
  private readonly dummyMatrix = new THREE.Matrix4();

  private stats: Stats | null = null;
  private rafId: number | null = null;
  private lastFrameTimeMs = 0;
  private accumulator = 0;
  private lastTelemetryMs = 0;
  private frameTimeAvgMs = 16.67;
  private currentDpr = 1;
  private maxDpr = 1.5;
  private initialized = false;
  private disposed = false;

  private readonly handleResize: () => void;
  private readonly handleVisibilityChange: () => void;

  constructor(host: HTMLElement, inputManager: InputManager) {
    this.host = host;
    this.inputManager = inputManager;
    this.session = new LocalSession(1);

    this.maxDpr = window.innerWidth < 768 ? 1.5 : 2.0;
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
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.Fog(0x0f172a, 55, 130);

    const aspect = host.clientWidth / Math.max(1, host.clientHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.5, 180);
    this.camera.position.set(0, 6.5, 11);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 1.0);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffffff, 1.8);
    this.sunLight.position.set(16, 26, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    this.sunLight.shadow.camera.left = -SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.right = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.top = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.bottom = -SHADOW_HALF_EXTENT;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.buildArenaVisuals();

    this.carRig = new CarVisualRig();
    this.scene.add(this.carRig.root);

    this.handleResize = () => {
      const width = this.host.clientWidth;
      const height = Math.max(1, this.host.clientHeight);
      this.maxDpr = window.innerWidth < 768 ? 1.5 : 2.0;
      this.currentDpr = Math.min(this.currentDpr, this.maxDpr);
      this.renderer.setPixelRatio(this.currentDpr);
      this.renderer.setSize(width, height);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    };

    this.handleVisibilityChange = () => {
      if (document.hidden) {
        this.stopLoop();
      } else if (this.initialized && !this.disposed) {
        this.lastFrameTimeMs = performance.now();
        this.startLoop();
      }
    };

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private buildArenaVisuals(): void {
    const checkerTexture = createCheckerTexture();
    this.ownedTextures.push(checkerTexture);

    const floorGeo = new THREE.PlaneGeometry(120, 120);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: checkerTexture,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.ownedGeometries.push(floorGeo);
    this.ownedMaterials.push(floorMat);

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    floor.matrixAutoUpdate = false;
    floor.updateMatrix();
    this.scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.6,
    });
    this.ownedMaterials.push(wallMat);

    const longWallGeo = new THREE.BoxGeometry(120, 2.5, 1);
    const sideWallGeo = new THREE.BoxGeometry(1, 2.5, 120);
    this.ownedGeometries.push(longWallGeo, sideWallGeo);

    const wallEntries: readonly [
      THREE.BufferGeometry,
      number,
      number,
      number,
    ][] = [
      [longWallGeo, 0, 1.25, -60],
      [longWallGeo, 0, 1.25, 60],
      [sideWallGeo, -60, 1.25, 0],
      [sideWallGeo, 60, 1.25, 0],
    ];

    for (const [geo, x, y, z] of wallEntries) {
      const wall = new THREE.Mesh(geo, wallMat);
      wall.position.set(x, y, z);
      wall.receiveShadow = true;
      wall.matrixAutoUpdate = false;
      wall.updateMatrix();
      this.scene.add(wall);
    }

    // Reference pylons rendered in a single draw call with InstancedMesh
    const pylonGeo = new THREE.ConeGeometry(0.65, 1.8, 10);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.5,
    });
    this.ownedGeometries.push(pylonGeo);
    this.ownedMaterials.push(pylonMat);

    const pylonCount = 12;
    const pylons = new THREE.InstancedMesh(pylonGeo, pylonMat, pylonCount);
    pylons.castShadow = true;
    pylons.receiveShadow = true;
    for (let i = 0; i < pylonCount; i += 1) {
      const angle = (i / pylonCount) * Math.PI * 2;
      const radius = 22;
      this.dummyMatrix.makeTranslation(
        Math.cos(angle) * radius,
        0.9,
        Math.sin(angle) * radius,
      );
      pylons.setMatrixAt(i, this.dummyMatrix);
    }
    pylons.instanceMatrix.needsUpdate = true;
    this.scene.add(pylons);
  }

  async init(): Promise<void> {
    await this.session.init();
    if (this.disposed) {
      this.session.dispose();
      return;
    }

    const snap = this.session.getCurrentSnapshot();
    const car = snap.cars[0];
    if (car) {
      this.carRig.syncFromSnapshot(car, car, 1);
    }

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
      stats.dom.style.top = '12px';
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

    const phase = useGameStore.getState().phase;
    const clampedDt = Math.min(rawDtSec, MAX_FRAME_DT);

    if (phase === 'racing') {
      this.accumulator += clampedDt;
      while (this.accumulator >= FIXED_DT) {
        const input = this.inputManager.sampleCommand(this.session.getTick());
        this.session.step(input);
        this.accumulator -= FIXED_DT;
      }
    }

    const prevCar = this.session.getPreviousSnapshot().cars[0];
    const currCar = this.session.getCurrentSnapshot().cars[0];
    const alpha = this.accumulator / FIXED_DT;

    if (prevCar && currCar) {
      this.carRig.syncFromSnapshot(prevCar, currCar, alpha);

      const yaw = this.carRig.root.rotation.y;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);

      this.cameraTargetPos.set(
        this.carRig.root.position.x + sinY * 10.5,
        this.carRig.root.position.y + 5.2,
        this.carRig.root.position.z + cosY * 10.5,
      );
      this.camera.position.lerp(this.cameraTargetPos, 0.12);

      this.cameraLookAt.set(
        this.carRig.root.position.x - sinY * 2.5,
        this.carRig.root.position.y + 1.0,
        this.carRig.root.position.z - cosY * 2.5,
      );
      this.camera.lookAt(this.cameraLookAt);

      this.sunLight.position.set(
        this.carRig.root.position.x + 16,
        26,
        this.carRig.root.position.z + 12,
      );
      this.sunLight.target.position.copy(this.carRig.root.position);
      this.sunLight.target.updateMatrixWorld();

      if (nowMs - this.lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
        this.lastTelemetryMs = nowMs;
        useGameStore.getState().setTelemetry({
          speedKmh: Math.round(currCar.speed * 3.6),
          isDrifting: currCar.isDrifting,
          fps: Math.round(1000 / Math.max(1, this.frameTimeAvgMs)),
        });
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.stats?.update();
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

    this.carRig.dispose();
    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }

    this.session.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
