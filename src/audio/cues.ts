import { PLAYER_CAR_ID } from '../sim/types';
import type { GameStoreState } from '../store/gameStore';
import type { PlayedSound } from './RaceMixer';

/** Plays as drawn unless it says otherwise. */
export type Cue = Pick<PlayedSound, 'sound'> & Partial<PlayedSound>;

/** Sounds that belong to a change of the game state. */
export function getCues(
  state: GameStoreState,
  previous: GameStoreState,
): Cue[] {
  const cues: Cue[] = [];
  const { phase, countdown, raceId, lapTimesMs, standings } = state;

  // The player pressed something, only the finish comes on its own
  if (phase !== previous.phase && phase !== 'finished') {
    cues.push({ sound: 'click' });
  }

  const isNewRace = raceId !== previous.raceId;
  if (phase === 'racing' && (isNewRace || countdown !== previous.countdown)) {
    if (countdown > 0) {
      // Every turn of the key sounds a whole tone higher
      cues.push({ sound: 'windUp', rate: 2 ** ((3 - countdown) / 6) });
    } else {
      cues.push({ sound: 'start' });
    }
  }

  if (lapTimesMs.length > previous.lapTimesMs.length) {
    const isRecord = state.bestLapMs !== previous.bestLapMs;
    cues.push({ sound: isRecord ? 'record' : 'lap' });
  }

  if (phase === 'finished' && standings !== previous.standings) {
    if (previous.phase === 'finished') {
      cues.push({ sound: 'print' });
    } else {
      cues.push({ sound: 'till' });
      if (state.isNewRecord) cues.push({ sound: 'stamp' });
      const place = standings.findIndex(({ id }) => id === PLAYER_CAR_ID);
      if (place === 0) {
        cues.push({ sound: 'win' });
      } else if (place === standings.length - 1) {
        cues.push({ sound: 'lose' });
      }
    }
  }
  return cues;
}
