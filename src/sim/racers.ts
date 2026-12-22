import type { BotSkill } from './BotController';
import { PLAYER_CAR_ID } from './types';

export type ToyKind = 'tin-car' | 'duck' | 'engine' | 'robot';

export interface RacerDefinition {
  id: string;
  name: string;
  toy: ToyKind;
  /** People drive the racers without it; a bot takes over after the finish. */
  bot?: BotSkill;
}

/** In grid order: the player starts last and has something to overtake. */
export const TOY_RACERS: readonly RacerDefinition[] = [
  { id: 'duck', name: 'Kačenka', toy: 'duck', bot: { pace: 21.6, lane: -2 } },
  {
    id: 'engine',
    name: 'Mašinka',
    toy: 'engine',
    bot: { pace: 23, lane: 2 },
  },
  { id: 'robot', name: 'Robot', toy: 'robot', bot: { pace: 24.4, lane: 0 } },
  { id: PLAYER_CAR_ID, name: 'Autíčko', toy: 'tin-car' },
];
