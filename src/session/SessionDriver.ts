import type { InputCommand, WorldSnapshot } from '../sim/types';

export interface SessionDriver {
  init(): Promise<void>;
  /** Back to the starting grid with a new countdown. */
  restart(): void;
  step(localInput: InputCommand | readonly InputCommand[]): WorldSnapshot;
  getTick(): number;
  getPreviousSnapshot(): WorldSnapshot;
  getCurrentSnapshot(): WorldSnapshot;
  dispose(): void;
}
