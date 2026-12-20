import type { InputCommand, WorldSnapshot } from '../sim/types';

export interface SessionDriver {
  init(): Promise<void>;
  step(localInput: InputCommand): WorldSnapshot;
  getTick(): number;
  getPreviousSnapshot(): WorldSnapshot;
  getCurrentSnapshot(): WorldSnapshot;
  dispose(): void;
}
