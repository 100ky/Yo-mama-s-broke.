import { beforeEach, describe, expect, it } from 'vitest';
import type { Standing } from '../sim/standings';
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
    useGameStore.setState({ bestLapMs: 20_000 });
  });

  it('winds the toys up higher and higher and lets them go', () => {
    expect(names(() => store().startRace())).toEqual(['click', 'windUp']);
    const cues = hear(() => {
      for (const countdown of [3, 3, 2, 2, 1, 1, 0, 0]) {
        sendTelemetry({ countdown });
      }
    });
    expect(cues.map(({ sound }) => sound)).toEqual([
      'windUp',
      'windUp',
      'start',
    ]);
    expect(cues[0].rate).toBeGreaterThan(1);
    expect(cues[1].rate).toBeGreaterThan(cues[0].rate ?? 0);
  });

  it('starts the countdown again after a restart during it', () => {
    store().startRace();
    store().togglePause();
    expect(names(() => store().startRace())).toEqual(['click', 'windUp']);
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
