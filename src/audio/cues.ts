import {
  FIXED_DT,
  PLAYER_CAR_ID,
  SECOND_PLAYER_CAR_ID,
  WINDING_TICKS,
} from '../sim/types';
import {
  type GameStoreState,
  getPlayerToy,
  getSecondPlayerToy,
} from '../store/gameStore';
import { type PlayedSound, VOICES } from './RaceMixer';

const WINDING_SECONDS = WINDING_TICKS * FIXED_DT;

/** Plays as drawn unless it says otherwise. */
export type Cue = Pick<PlayedSound, 'sound'> & Partial<PlayedSound>;

/** Sounds that belong to a change of the game state. */
export function getCues(
  state: GameStoreState,
  previous: GameStoreState,
): Cue[] {
  const cues: Cue[] = [];
  const {
    phase,
    countdown,
    track,
    lapTimesMs,
    p2LapTimesMs,
    standings,
    playerCount,
    keyBindings,
  } = state;

  // The player pressed something, only the finish comes on its own
  const isPressed = phase !== previous.phase && phase !== 'finished';
  if (state.upgrades !== previous.upgrades) {
    cues.push({ sound: 'repair' });
  }
  if (
    isPressed ||
    track !== previous.track ||
    playerCount !== previous.playerCount ||
    keyBindings !== previous.keyBindings
  ) {
    cues.push({ sound: 'click' });
  }
  if (
    state.racers !== previous.racers &&
    playerCount === previous.playerCount
  ) {
    const pickedToy =
      state.lastPickedPlayer === 2
        ? getSecondPlayerToy(state)
        : getPlayerToy(state);
    // Whoever cannot speak lets the player hear the spring
    cues.push({ sound: VOICES[pickedToy] ?? 'windUp' });
  }

  if (phase === 'racing' && countdown !== previous.countdown) {
    if (countdown === 0) {
      cues.push({ sound: 'start' });
    } else if (countdown <= WINDING_SECONDS) {
      // Every turn of the key sounds a whole tone higher
      const turn = WINDING_SECONDS - countdown;
      cues.push({ sound: 'windUp', rate: 2 ** (turn / 6) });
    }
  }

  if (
    lapTimesMs.length > previous.lapTimesMs.length ||
    p2LapTimesMs.length > previous.p2LapTimesMs.length
  ) {
    const isRecord = state.bestLapsMs !== previous.bestLapsMs;
    cues.push({ sound: isRecord ? 'record' : 'lap' });
  }

  if (phase === 'finished' && standings !== previous.standings) {
    if (previous.phase === 'finished') {
      cues.push({ sound: 'print' });
    } else {
      cues.push({ sound: 'till' });
      if (state.isNewRecord) cues.push({ sound: 'stamp' });
      const humanPlaces = standings.flatMap(({ id }, i) =>
        id === PLAYER_CAR_ID ||
        (playerCount === 2 && id === SECOND_PLAYER_CAR_ID)
          ? [i]
          : [],
      );
      if (humanPlaces.includes(0)) {
        cues.push({ sound: 'win' });
      } else if (
        humanPlaces.length > 0 &&
        Math.min(...humanPlaces) >= standings.length - humanPlaces.length
      ) {
        cues.push({ sound: 'lose' });
      }
    }
  }
  return cues;
}
