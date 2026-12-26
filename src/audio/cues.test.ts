import { beforeEach, describe, expect, it } from 'vitest';
import type { ToyKind } from '../sim/racers';
import type { Standing } from '../sim/standings';
import { AQUARIUM_TRACK, SNACK_TRACK } from '../sim/tracks';
import { type GameTelemetry, useGameStore } from '../store/gameStore';
import { type Cue, getCues } from './cues';

const store = () => useGameStore.getState();

/** Everything that sounds while the game goes through the given changes. */
function hear(play: () => void): Cue[] {
  const cues: Cue[] = [];
  const unsubscribe = useGameStore.subscribe((state, previous) => {
    cues.push(...getCues(state, previous));
  });
  play();
  unsubscribe();
  return cues;
}

const names = (play: () => void) => hear(play).map(({ sound }) => sound);

function sendTelemetry(telemetry: Partial<GameTelemetry>): void {
  store().setTelemetry({ ...store(), ...telemetry });
}

const results = (...ids: string[]): Standing[] =>
  ids.map((id) => ({ id, totalMs: null }));

describe('getCues', () => {
  beforeEach(() => {
    store().returnToMenu();
    useGameStore.setState({
      track: SNACK_TRACK,
      bestLapsMs: { snack: 20_000 },
    });
  });

  it('winds the toys up higher and higher and lets them go', () => {
    expect(names(() => store().startRace())).toEqual(['click']);
    const cues = hear(() => {
      for (const countdown of [5, 4, 3, 3, 2, 2, 1, 1, 0, 0]) {
        sendTelemetry({ countdown });
      }
    });
    expect(cues.map(({ sound }) => sound)).toEqual([
      'windUp',
      'windUp',
      'windUp',
      'start',
    ]);
    const rates = cues.map(({ rate = 0 }) => rate);
    expect(rates[0]).toBe(1);
    expect(rates[1]).toBeGreaterThan(rates[0]);
    expect(rates[2]).toBeGreaterThan(rates[1]);
  });

  it('winds up again after a restart during the countdown', () => {
    store().startRace();
    sendTelemetry({ countdown: 3 });
    store().togglePause();
    expect(names(() => store().startRace())).toEqual(['click']);
    expect(names(() => sendTelemetry({ countdown: 3 }))).toEqual(['windUp']);
  });

  it('answers a pick of another track', () => {
    expect(names(() => store().pickTrack(AQUARIUM_TRACK))).toEqual(['click']);
    expect(names(() => store().pickTrack(AQUARIUM_TRACK))).toEqual([]);
  });

  it('lets the picked toy speak', () => {
    const pick = (toy: ToyKind) => names(() => store().pickToy(toy));
    expect(pick('duck')).toEqual(['quack']);
    expect(pick('robot')).toEqual(['beep']);
    expect(pick('tin-car')).toEqual(['windUp']);
  });

  it('answers the buttons of the pause', () => {
    store().startRace();
    expect(names(() => store().togglePause())).toEqual(['click']);
    expect(names(() => store().togglePause())).toEqual(['click']);
  });

  it('tells a record from an ordinary lap', () => {
    store().startRace();
    expect(names(() => store().completeLap(21_000))).toEqual(['lap']);
    expect(names(() => store().completeLap(19_000))).toEqual(['record']);
  });

  it('prints the results and adds everybody who arrives later', () => {
    store().startRace();
    const middle = results('robot', 'player', 'duck');
    expect(names(() => store().finishRace(middle))).toEqual(['till']);
    expect(names(() => store().finishRace([...middle]))).toEqual(['print']);
  });

  it('plays for the winner and for the last one', () => {
    store().startRace();
    expect(
      names(() => store().finishRace(results('player', 'robot', 'duck'))),
    ).toEqual(['till', 'win']);
    store().startRace();
    expect(
      names(() => store().finishRace(results('robot', 'duck', 'player'))),
    ).toEqual(['till', 'lose']);
  });

  it('stamps the receipt of a record race', () => {
    store().startRace();
    store().completeLap(19_000);
    expect(
      names(() => store().finishRace(results('robot', 'player', 'duck'))),
    ).toEqual(['till', 'stamp']);
  });
});
