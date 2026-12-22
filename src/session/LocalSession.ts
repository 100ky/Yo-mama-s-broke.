import { SimulationWorld } from '../sim/SimulationWorld';
import type { Track } from '../sim/track';
import type { InputCommand, WorldSnapshot } from '../sim/types';
import type { SessionDriver } from './SessionDriver';

const EMPTY_SNAPSHOT: WorldSnapshot = {
  tick: 0,
  race: { totalLaps: 0, countdownTicks: 0, timeMs: 0 },
  cars: [],
};

export class LocalSession implements SessionDriver {
  private readonly track: Track;
  private readonly seed: number;
  private world: SimulationWorld | null = null;
  private prevSnapshot = EMPTY_SNAPSHOT;
  private currSnapshot = EMPTY_SNAPSHOT;

  constructor(track: Track, seed = 1) {
    this.track = track;
    this.seed = seed;
  }

  async init(): Promise<void> {
    if (this.world) return;
    this.world = await SimulationWorld.create(this.track, this.seed);
    this.showInitialSnapshot(this.world);
  }

  restart(): void {
    if (!this.world) {
      throw new Error('LocalSession.restart() called before init()');
    }
    this.world = this.world.restart();
    this.showInitialSnapshot(this.world);
  }

  private showInitialSnapshot(world: SimulationWorld): void {
    this.prevSnapshot = world.getSnapshot();
    this.currSnapshot = this.prevSnapshot;
  }

  step(localInput: InputCommand): WorldSnapshot {
    if (!this.world) {
      throw new Error('LocalSession.step() called before init()');
    }
    this.prevSnapshot = this.currSnapshot;
    this.currSnapshot = this.world.step(localInput);
    return this.currSnapshot;
  }

  getTick(): number {
    return this.world?.getTick() ?? 0;
  }

  getPreviousSnapshot(): WorldSnapshot {
    return this.prevSnapshot;
  }

  getCurrentSnapshot(): WorldSnapshot {
    return this.currSnapshot;
  }

  dispose(): void {
    this.world?.dispose();
    this.world = null;
  }
}
