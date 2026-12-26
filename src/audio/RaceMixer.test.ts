import { describe, expect, it } from 'vitest';
import { lineUpRacers } from '../sim/racers';
import type { CarSnapshot, WorldSnapshot } from '../sim/types';
import { RaceMixer } from './RaceMixer';

const TOY_RACERS = lineUpRacers('tin-car');
const [DUCK, ENGINE, ROBOT, PLAYER] = [0, 1, 2, 3];

/** The player's car stands at the origin and faces -Z, the toys are far away. */
function race(
  changes: Record<number, Partial<CarSnapshot>> = {},
  countdownTicks = 0,
): WorldSnapshot {
  return {
    tick: 0,
    race: { totalLaps: 3, countdownTicks, timeMs: 0 },
    cars: TOY_RACERS.map(({ id }, i) => ({
      id,
      position: { x: 0, y: 0, z: i === PLAYER ? 0 : -500 - i * 50 },
      yaw: 0,
      up: { x: 0, y: 1, z: 0 },
      speed: 0,
      steer: 0,
      isDrifting: false,
      isGrounded: true,
      isHeld: false,
      impact: 0,
      damageMask: 0,
      hp: 100,
      maxHp: 100,
      heldItem: null,
      isBoosting: false,
      isStunned: false,
      wear: 0,
      progress: 0,
      lateral: 0,
      place: 1,
      lapTimesMs: [],
      isWrongWay: false,
      ...changes[i],
    })),
    pickups: [],
    hazards: [],
  };
}

const at = (x: number, z: number) => ({ position: { x, y: 0, z } });

/** The levels once they have settled. */
function listen(snapshot: WorldSnapshot, isRacing = true): RaceMixer {
  const mixer = new RaceMixer(TOY_RACERS);
  for (let i = 0; i < 400; i += 1) {
    mixer.update(snapshot, isRacing);
  }
  return mixer;
}

function level(mixer: RaceMixer, sound: string) {
  const loop = mixer.loops.find((candidate) => candidate.sound === sound);
  if (!loop) throw new Error(`No loop called ${sound}`);
  return loop;
}

const names = (mixer: RaceMixer) => mixer.hits.map(({ sound }) => sound);

describe('RaceMixer', () => {
  it('is silent on the grid and whirrs from the start on', () => {
    for (const { volume } of listen(race({}, 60)).loops) {
      expect(volume).toBe(0);
    }
    expect(level(listen(race()), 'clockwork').volume).toBeGreaterThan(0.1);
  });

  it('sounds louder and higher the faster the car goes', () => {
    const slow = level(listen(race({ [PLAYER]: { speed: 5 } })), 'clockwork');
    const fast = level(listen(race({ [PLAYER]: { speed: 25 } })), 'clockwork');
    expect(fast.volume).toBeGreaterThan(slow.volume * 1.5);
    expect(fast.rate).toBeGreaterThan(slow.rate * 1.5);
  });

  it('places the other toys by their distance and side', () => {
    const speed = 20;
    const near = listen(race({ [DUCK]: { ...at(4, 0), speed } }));
    const far = listen(race({ [DUCK]: { ...at(40, 0), speed } }));
    expect(level(near, 'clatter').volume).toBeGreaterThan(
      level(far, 'clatter').volume * 5,
    );
    expect(level(near, 'clatter').pan).toBeGreaterThan(0.3);

    // Turned to -X, the player has the same duck behind and the robot on the left
    const turned = listen(
      race({
        [PLAYER]: { yaw: Math.PI / 2 },
        [DUCK]: { ...at(4, 0), speed },
        [ROBOT]: { ...at(0, 4), speed },
      }),
    );
    expect(level(turned, 'clatter').pan).toBeCloseTo(0);
    expect(level(turned, 'tramp').pan).toBeLessThan(-0.3);
  });

  it('squeals only in a drift', () => {
    const straight = listen(race({ [PLAYER]: { speed: 20 } }));
    const drift = listen(race({ [PLAYER]: { speed: 20, isDrifting: true } }));
    expect(level(straight, 'skid').volume).toBe(0);
    expect(level(drift, 'skid').volume).toBeGreaterThan(0.5);
  });

  it('knocks once for a hit into the wall, then scrapes along it', () => {
    const mixer = listen(race({ [PLAYER]: { speed: 20 } }));
    mixer.update(race({ [PLAYER]: { speed: 8, impact: 18 } }), true);
    expect(names(mixer)).toEqual(['knock']);
    expect(mixer.hits[0].volume).toBe(1);

    mixer.update(race({ [PLAYER]: { speed: 8, impact: 4 } }), true);
    expect(names(mixer)).toEqual([]);

    for (let i = 0; i < 60; i += 1) {
      mixer.update(race({ [PLAYER]: { speed: 8, impact: 0.8 } }), true);
      expect(names(mixer)).toEqual([]);
    }
    expect(level(mixer, 'scrape').volume).toBeGreaterThan(0.5);
  });

  it('gives a bumped toy a voice, but does not let it go on and on', () => {
    const mixer = listen(race());
    const bump = race({
      [DUCK]: { ...at(1.8, 0), impact: 6 },
      [PLAYER]: { impact: 6 },
    });
    mixer.update(bump, true);
    expect(names(mixer)).toEqual(['clank', 'quack']);
    expect(mixer.hits[0].pan).toBeGreaterThan(0);

    for (let i = 0; i < 30; i += 1) {
      mixer.update(race(), true);
    }
    mixer.update(bump, true);
    expect(names(mixer)).toEqual(['clank']);
  });

  it('has no words for a light touch or a quarrel of two others', () => {
    const mixer = listen(race());
    mixer.update(
      race({
        [ROBOT]: { ...at(0, 2), impact: 3 },
        [PLAYER]: { impact: 3 },
      }),
      true,
    );
    expect(names(mixer)).toEqual(['clank']);

    const others = listen(race());
    others.update(
      race({
        [DUCK]: { ...at(0, -10), impact: 9 },
        [ENGINE]: { ...at(0, -12), impact: 9 },
      }),
      true,
    );
    expect(names(others)).toEqual(['clank']);
    expect(others.hits[0].volume).toBeLessThan(0.6);
  });

  it('puts the toys down on the grid one by one', () => {
    const mixer = new RaceMixer(TOY_RACERS);
    const held = { ...at(2, 0), isHeld: true, isGrounded: false };
    const standing = at(2, 0);
    mixer.update(race({ [DUCK]: held, [ROBOT]: held }, 300), true);
    expect(names(mixer)).toEqual([]);
    mixer.update(race({ [DUCK]: standing, [ROBOT]: held }, 299), true);
    expect(names(mixer)).toEqual(['knock']);
    mixer.update(race({ [DUCK]: standing, [ROBOT]: standing }, 298), true);
    expect(names(mixer)).toEqual(['knock']);
    mixer.update(race({ [DUCK]: standing, [ROBOT]: standing }, 297), true);
    expect(names(mixer)).toEqual([]);
  });

  it('lands louder after a longer flight', () => {
    const fly = (ticks: number) => {
      const mixer = listen(race({ [PLAYER]: { speed: 20 } }));
      for (let i = 0; i < ticks; i += 1) {
        mixer.update(
          race({ [PLAYER]: { speed: 20, isGrounded: false } }),
          true,
        );
        expect(names(mixer)).toEqual([]);
      }
      mixer.update(race({ [PLAYER]: { speed: 20 } }), true);
      return mixer.hits;
    };
    expect(fly(4)).toEqual([]);
    const [short] = fly(20);
    const [long] = fly(50);
    expect(short.sound).toBe('land');
    expect(long.volume).toBe(1);
    expect(short.volume).toBeLessThan(0.6);
  });

  it('lets a toy call out over the gap, once', () => {
    const mixer = listen(race());
    const heard: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      mixer.update(race({ [DUCK]: { ...at(3, 0), isGrounded: false } }), true);
      heard.push(...names(mixer));
    }
    expect(heard).toEqual(['quack']);
  });

  it('whistles when a hand saves a toy from a fall', () => {
    const mixer = listen(race());
    const falling = { isGrounded: false };
    mixer.update(race({ [PLAYER]: falling }), true);
    mixer.update(race({ [PLAYER]: { ...falling, isHeld: true } }), true);
    expect(names(mixer)).toEqual(['lift']);
    mixer.update(race({ [PLAYER]: { ...falling, isHeld: true } }), true);
    expect(names(mixer)).toEqual([]);
    mixer.update(race(), true);
    expect(names(mixer)).toEqual(['knock']);
  });

  it('fades out behind the results', () => {
    const mixer = listen(race({ [PLAYER]: { speed: 25 } }));
    const crash = race({ [PLAYER]: { speed: 25, impact: 20 } });
    for (let i = 0; i < 400; i += 1) {
      mixer.update(crash, false);
      expect(mixer.hits).toEqual([]);
    }
    expect(level(mixer, 'clockwork').volume).toBeLessThan(0.001);
  });

  it('starts another race from silence', () => {
    const mixer = listen(race({ [PLAYER]: { speed: 25 } }));
    mixer.reset();
    mixer.update(race({}, 180), true);
    expect(level(mixer, 'clockwork').volume).toBe(0);
  });

  it('plays item, boost, breakage, repair, and spinOut cues on transitions', () => {
    const mixer = listen(race());
    mixer.update(
      race({ [PLAYER]: { isBoosting: true, heldItem: 'marble' } }),
      true,
    );
    expect(names(mixer)).toEqual(['boost', 'pickup']);

    mixer.update(race({ [PLAYER]: { heldItem: null } }), true);
    expect(names(mixer)).toEqual(['shoot']);

    mixer.update(race({ [PLAYER]: { damageMask: 1, isStunned: true } }), true);
    expect(names(mixer)).toEqual(['spinOut', 'partOff']);

    mixer.update(race({ [PLAYER]: { damageMask: 0, isStunned: false } }), true);
    expect(names(mixer)).toEqual(['repair']);
  });
});
