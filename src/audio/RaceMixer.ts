import type { RacerDefinition, ToyKind } from '../sim/racers';
import {
  type CarSnapshot,
  PLAYER_CAR_ID,
  type WorldSnapshot,
} from '../sim/types';
import type { SoundName } from './toySounds';

export interface PlayedSound {
  readonly sound: SoundName;
  /** 0 to 1, multiplies the volume of the recipe. */
  volume: number;
  /** Playback speed and pitch, 1 as drawn. */
  rate: number;
  /** -1 left, 1 right */
  pan: number;
}

const DRIVING_SOUNDS: Record<ToyKind, SoundName> = {
  'tin-car': 'clockwork',
  duck: 'clatter',
  engine: 'chuff',
  robot: 'tramp',
};
/** What the toys say when the player bumps into them, or high up in the air. */
const VOICES: Partial<Record<ToyKind, SoundName>> = {
  duck: 'quack',
  engine: 'whistle',
  robot: 'beep',
};

/** Driving sounds are drawn for this speed [m/s]. */
const DRAWN_SPEED = 22;
/** The player's spring whirrs a little even when the car is stuck. */
const IDLE_VOLUME = 0.25;
/** Half as loud from this far away [m]. */
const HALF_VOLUME_DISTANCE = 10;
/** Part of the way to the new level made in one tick. */
const FOLLOW = 0.2;
/** Loops fade out behind the results and come back with the next race. */
const FADE = 0.02;

/** Weaker contacts scrape [m/s]. */
const MIN_HIT = 2;
/** The toys only complain about a proper bump [m/s]. */
const MIN_RUDE_HIT = 4;
/** Hits do not get any louder from here [m/s]. */
const HARD_HIT = 14;
/** Two cars at this distance can touch [m]. */
const TOUCHING_DISTANCE = 3;
/** A bounce is one hit, not one per tick [ticks]. */
const HIT_PAUSE = 10;
const VOICE_PAUSE = 150;

/** A hand puts the toy down gently. */
const PUT_DOWN_VOLUME = 0.4;
/** Shorter hops do not make a sound, longer flights no louder one [ticks]. */
const MIN_FLIGHT = 12;
const LONG_FLIGHT = 45;
/** Toys call out this long after they have taken off [ticks]. */
const FLIGHT_CALL = 15;
const FLIGHT_CALL_VOLUME = 0.6;

function distanceBetween(a: CarSnapshot, b: CarSnapshot): number {
  return Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
}

/** Decides what the player hears from the race; AudioManager only plays it. */
export class RaceMixer {
  /** Always playing, most of the time some of them at zero volume. */
  readonly loops: readonly PlayedSound[];
  /** Everything that got hit, landed or was picked up in the last tick. */
  readonly hits: PlayedSound[] = [];
  private readonly toys: readonly ToyKind[];
  private readonly playerIndex: number;
  /** One per car, in the order of snapshot.cars. */
  private readonly driving: readonly PlayedSound[];
  private readonly skid: PlayedSound;
  private readonly scrape: PlayedSound;
  private readonly hitPauses: number[];
  private readonly voicePauses: number[];
  /** Time in the air so far. */
  private readonly flights: number[];
  private readonly wereHeld: boolean[];
  private readonly wereWet: boolean[];
  private waterY = Number.NEGATIVE_INFINITY;
  private presence = 0;

  constructor(racers: readonly RacerDefinition[]) {
    const createLoop = (sound: SoundName): PlayedSound => ({
      sound,
      volume: 0,
      rate: 1,
      pan: 0,
    });
    this.toys = racers.map(({ toy }) => toy);
    this.playerIndex = racers.findIndex(({ id }) => id === PLAYER_CAR_ID);
    this.driving = this.toys.map((toy) => createLoop(DRIVING_SOUNDS[toy]));
    this.skid = createLoop('skid');
    this.scrape = createLoop('scrape');
    this.loops = [...this.driving, this.skid, this.scrape];
    this.hitPauses = racers.map(() => 0);
    this.voicePauses = racers.map(() => 0);
    this.flights = racers.map(() => 0);
    this.wereHeld = racers.map(() => false);
    this.wereWet = racers.map(() => false);
  }

  /** Silence before a new race, on a track with water of the given height. */
  reset(waterY = Number.NEGATIVE_INFINITY): void {
    this.waterY = waterY;
    this.presence = 0;
    for (const loop of this.loops) {
      loop.volume = 0;
    }
    this.hitPauses.fill(0);
    this.voicePauses.fill(0);
    this.flights.fill(0);
    this.wereHeld.fill(false);
    this.wereWet.fill(false);
  }

  /** Goes on after the finish, but only to let the race fade out. */
  update({ race, cars }: WorldSnapshot, isRacing: boolean): void {
    const player = cars[this.playerIndex];
    this.presence += ((isRacing ? 1 : 0) - this.presence) * FADE;

    for (let i = 0; i < cars.length; i += 1) {
      const isPlayer = i === this.playerIndex;
      const pace = cars[i].speed / DRAWN_SPEED;
      const idle = isPlayer && race.countdownTicks === 0 ? IDLE_VOLUME : 0;
      this.follow(
        this.driving[i],
        (idle + (1 - idle) * Math.min(1, pace)) *
          this.getLoudness(cars[i], player),
        0.4 + 0.6 * pace,
        this.getPan(cars[i], player),
      );
    }

    const pace = player.speed / DRAWN_SPEED;
    const rate = 0.8 + 0.2 * pace;
    const isScraping = player.impact > 0 && player.impact < MIN_HIT;
    const skidVolume = player.isDrifting ? Math.min(1, pace) : 0;
    const scrapeVolume = isScraping ? Math.min(1, 2 * pace) : 0;
    this.follow(this.skid, skidVolume, rate, 0);
    this.follow(this.scrape, scrapeVolume, rate, 0);

    this.hits.length = 0;
    if (isRacing) {
      this.collectFlights(cars, player, race.countdownTicks > 0);
      this.collectHits(cars, player);
    }
  }

  /** Jumps in volume or pitch would click. */
  private follow(
    loop: PlayedSound,
    volume: number,
    rate: number,
    pan: number,
  ): void {
    loop.volume += (volume * this.presence - loop.volume) * FOLLOW;
    loop.rate += (rate - loop.rate) * FOLLOW;
    loop.pan += (pan - loop.pan) * FOLLOW;
  }

  private getLoudness(car: CarSnapshot, player: CarSnapshot): number {
    const distance = distanceBetween(car, player);
    return 1 / (1 + (distance / HALF_VOLUME_DISTANCE) ** 2);
  }

  private getPan(car: CarSnapshot, player: CarSnapshot): number {
    const right =
      (car.position.x - player.position.x) * Math.cos(player.yaw) -
      (car.position.z - player.position.z) * Math.sin(player.yaw);
    return right / (distanceBetween(car, player) + 3);
  }

  /** Jumps, and hands that put the toys on the grid or save them from a fall. */
  private collectFlights(
    cars: readonly CarSnapshot[],
    player: CarSnapshot,
    isOnGrid: boolean,
  ): void {
    for (let i = 0; i < cars.length; i += 1) {
      const { isHeld, isGrounded, position } = cars[i];
      const wasHeld = this.wereHeld[i];
      const wasWet = this.wereWet[i];
      const flight = this.flights[i];
      const isWet = flight >= MIN_FLIGHT && position.y < this.waterY;
      this.wereHeld[i] = isHeld;
      this.wereWet[i] = isWet;
      this.flights[i] = isHeld || isGrounded ? 0 : flight + 1;

      const loudness = this.getLoudness(cars[i], player);
      const pan = this.getPan(cars[i], player);
      if (wasHeld && !isHeld) {
        const volume = PUT_DOWN_VOLUME * loudness;
        this.hits.push({ sound: 'knock', volume, rate: 1.25, pan });
      } else if (!wasHeld && isHeld && !isOnGrid) {
        this.hits.push({ sound: 'lift', volume: loudness, rate: 1, pan });
      } else if (!wasWet && isWet) {
        this.hits.push({ sound: 'splash', volume: loudness, rate: 1, pan });
      } else if (isGrounded && flight >= MIN_FLIGHT) {
        const strength = Math.min(1, flight / LONG_FLIGHT);
        const rate = 1.15 - 0.15 * strength;
        this.hits.push({
          sound: 'land',
          volume: strength * loudness,
          rate,
          pan,
        });
      } else if (flight === FLIGHT_CALL) {
        this.callOut(i, FLIGHT_CALL_VOLUME * loudness, pan);
      }
    }
  }

  private callOut(index: number, volume: number, pan: number): void {
    const sound = VOICES[this.toys[index]];
    if (!sound || this.voicePauses[index] > 0) return;
    this.hits.push({ sound, volume, rate: 1, pan });
    this.voicePauses[index] = VOICE_PAUSE;
  }

  private collectHits(cars: readonly CarSnapshot[], player: CarSnapshot): void {
    for (let i = 0; i < cars.length; i += 1) {
      this.hitPauses[i] -= 1;
      this.voicePauses[i] -= 1;
    }
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (car.impact < MIN_HIT || this.hitPauses[i] > 0) continue;

      // A collision changes the speed of both cars in the same tick
      const other = cars.findIndex(
        (candidate, j) =>
          j !== i &&
          candidate.impact > 0 &&
          distanceBetween(candidate, car) < TOUCHING_DISTANCE,
      );
      const strength = Math.min(1, car.impact / HARD_HIT) ** 0.6;
      const volume = strength * this.getLoudness(car, player);
      const pan = this.getPan(car, player);
      this.hits.push({
        sound: other === -1 ? 'knock' : 'clank',
        volume,
        rate: 1.2 - 0.3 * strength,
        pan,
      });
      this.hitPauses[i] = HIT_PAUSE;
      if (other === -1) continue;

      this.hitPauses[other] = HIT_PAUSE;
      if (car.impact < MIN_RUDE_HIT) continue;
      if (i !== this.playerIndex && other !== this.playerIndex) continue;
      this.callOut(i === this.playerIndex ? other : i, 1, pan);
    }
  }
}
