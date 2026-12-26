import type { BotSkill } from './BotController';
import { PLAYER_CAR_ID, SECOND_PLAYER_CAR_ID } from './types';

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
  { kind: 'duck', name: 'Kačenka', note: 'Dřevěná, na klíček' },
  { kind: 'engine', name: 'Mašinka', note: 'Funí, kouří a houká' },
  { kind: 'robot', name: 'Robot', note: 'Na přepínač, pípá' },
];

/** From the front of the grid to the back. */
const BOTS: readonly BotSkill[] = [
  { pace: 25.4, lane: -2, aggression: 0.75, clumsiness: 0.55 },
  { pace: 26.6, lane: 2, aggression: 0.6, clumsiness: 0.75 },
  { pace: 27.6, lane: 0, aggression: 0.9, clumsiness: 0.45 },
];

/**
 * Everybody in grid order. Bots drive the toys that the players did not pick;
 * human players start at the back. Neither ids nor skills depend on the toys,
 * so picks can change without a new session.
 */
export function lineUpRacers(
  playerToy: ToyKind,
  secondPlayerToy?: ToyKind,
): readonly RacerDefinition[] {
  const firstToy = TOYS.find(({ kind }) => kind === playerToy) ?? TOYS[0];
  if (secondPlayerToy === undefined) {
    return [
      ...TOYS.filter(({ kind }) => kind !== firstToy.kind).map(
        ({ kind, name }, i) => ({
          id: `bot-${i + 1}`,
          name,
          toy: kind,
          bot: BOTS[i],
        }),
      ),
      { id: PLAYER_CAR_ID, name: firstToy.name, toy: firstToy.kind },
    ];
  }

  const secondToy =
    (secondPlayerToy !== firstToy.kind
      ? TOYS.find(({ kind }) => kind === secondPlayerToy)
      : undefined) ??
    TOYS.find(({ kind }) => kind !== firstToy.kind) ??
    TOYS[1];
  const botToys = TOYS.filter(
    ({ kind }) => kind !== firstToy.kind && kind !== secondToy.kind,
  );
  const botSkills = BOTS.slice(BOTS.length - botToys.length);
  return [
    ...botToys.map(({ kind, name }, i) => ({
      id: `bot-${i + 1}`,
      name,
      toy: kind,
      bot: botSkills[i],
    })),
    { id: PLAYER_CAR_ID, name: firstToy.name, toy: firstToy.kind },
    { id: SECOND_PLAYER_CAR_ID, name: secondToy.name, toy: secondToy.kind },
  ];
}
