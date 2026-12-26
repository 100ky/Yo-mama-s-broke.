import type { BotSkill } from './BotController';
import { PLAYER_CAR_ID } from './types';

export type ToyKind = 'tin-car' | 'duck' | 'engine' | 'robot';

export interface ToyDefinition {
  kind: ToyKind;
  name: string;
  /** A few words for the menu. */
  note: string;
}

export interface RacerDefinition {
  id: string;
  name: string;
  toy: ToyKind;
  /** People drive the racers without it; a bot takes over after the finish. */
  bot?: BotSkill;
}

/**
 * In the order of the menu; the first one is picked at the beginning. Toys differ
 * in looks and sounds only, so that everybody can race with their favourite.
 */
export const TOYS: readonly ToyDefinition[] = [
  { kind: 'tin-car', name: 'Autíčko', note: 'Plechové, na klíček' },
  { kind: 'duck', name: 'Kačenka', note: 'Dřevěná a kváká' },
  { kind: 'engine', name: 'Mašinka', note: 'Funí a houká' },
  { kind: 'robot', name: 'Robot', note: 'Pochoduje a pípá' },
];

/** From the front of the grid to the back. */
const BOTS: readonly BotSkill[] = [
  { pace: 21.6, lane: -2 },
  { pace: 23, lane: 2 },
  { pace: 24.4, lane: 0 },
];

/**
 * Everybody in grid order. Bots drive the toys that the player did not pick; the
 * player starts last and has something to overtake. Neither ids nor skills depend
 * on the toys, so the pick can change without a new session.
 */
export function lineUpRacers(playerToy: ToyKind): readonly RacerDefinition[] {
  const isPicked = ({ kind }: ToyDefinition) => kind === playerToy;
  const toBot = ({ kind, name }: ToyDefinition, i: number) => ({
    id: `bot-${i + 1}`,
    name,
    toy: kind,
    bot: BOTS[i],
  });
  const toPlayer = ({ kind, name }: ToyDefinition) => ({
    id: PLAYER_CAR_ID,
    name,
    toy: kind,
  });
  return [
    ...TOYS.filter((toy) => !isPicked(toy)).map(toBot),
    ...TOYS.filter(isPicked).map(toPlayer),
  ];
}
