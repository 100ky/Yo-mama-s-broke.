import type { ToyKind } from '../../sim/racers';
import type { CarVisualRig } from '../CarVisualRig';
import { DuckRig } from './DuckRig';
import { RobotRig } from './RobotRig';
import { SteamEngineRig } from './SteamEngineRig';
import { TinCarRig } from './TinCarRig';

const RIGS: Record<ToyKind, new () => CarVisualRig> = {
  'tin-car': TinCarRig,
  duck: DuckRig,
  engine: SteamEngineRig,
  robot: RobotRig,
};

export function createToyRig(toy: ToyKind): CarVisualRig {
  return new RIGS[toy]();
}
