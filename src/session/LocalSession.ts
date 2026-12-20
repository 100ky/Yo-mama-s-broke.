import { SimulationWorld } from '../sim/SimulationWorld';
import type { InputCommand, WorldSnapshot } from '../sim/types';
import type { SessionDriver } from './SessionDriver';

export class LocalSession implements SessionDriver {
  private readonly seed: number;
  private world: SimulationWorld | null = null;
  private prevSnapshot: WorldSnapshot = { tick: 0, cars: [] };
  private currSnapshot: WorldSnapshot = { tick: 0, cars: [] };

  constructor(seed = 1) {
    this.seed = seed;
  }

  async init(): Promise<void> {
    if (this.world) return;
    this.world = await SimulationWorld.create(this.seed);
    const initial = this.world.getSnapshot();
    this.prevSnapshot = initial;
    this.currSnapshot = initial;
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
