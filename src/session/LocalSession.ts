import { BotController, type BotSkill } from '../sim/BotController';
import type { RacerDefinition } from '../sim/racers';
import { SimulationWorld } from '../sim/SimulationWorld';
import type { Track } from '../sim/track';
import {
  type InputCommand,
  PLAYER_CAR_ID,
  type WorldSnapshot,
} from '../sim/types';
import type { SessionDriver } from './SessionDriver';

const EMPTY_SNAPSHOT: WorldSnapshot = {
  tick: 0,
  race: { totalLaps: 0, countdownTicks: 0, timeMs: 0 },
  cars: [],
};

/** Drives the player's car after the finish. */
const CO_DRIVER: BotSkill = { pace: 25, lane: 0 };

/** Race of one local player against bots. */
export class LocalSession implements SessionDriver {
  private readonly track: Track;
  private readonly racers: readonly RacerDefinition[];
  private readonly playerIndex: number;
  private readonly seed: number;
  private races = 0;
  private world: SimulationWorld | null = null;
  private bots: readonly BotController[] = [];
  private prevSnapshot = EMPTY_SNAPSHOT;
  private currSnapshot = EMPTY_SNAPSHOT;

  constructor(track: Track, racers: readonly RacerDefinition[], seed = 1) {
    this.track = track;
    this.racers = racers;
    this.playerIndex = racers.findIndex(({ id }) => id === PLAYER_CAR_ID);
    this.seed = seed;
  }

  async init(): Promise<void> {
    if (this.world) return;
    const carIds = this.racers.map(({ id }) => id);
    this.lineUp(await SimulationWorld.create(this.track, carIds, this.seed));
  }

  restart(): void {
    if (!this.world) {
      throw new Error('LocalSession.restart() called before init()');
    }
    this.lineUp(this.world.restart());
  }

  private lineUp(world: SimulationWorld): void {
    this.world = world;
    // Other seeds every time, so that no two races are the same
    this.bots = this.racers.map(({ bot }, i) => {
      const seed = this.seed + this.races * this.racers.length + i;
      return new BotController(
        this.track,
        bot ?? CO_DRIVER,
        seed,
        i,
        this.playerIndex,
      );
    });
    this.races += 1;
    this.prevSnapshot = world.getSnapshot();
    this.currSnapshot = this.prevSnapshot;
  }

  step(localInput: InputCommand): WorldSnapshot {
    if (!this.world) {
      throw new Error('LocalSession.step() called before init()');
    }
    const snapshot = this.currSnapshot;
    const player = snapshot.cars[this.playerIndex];
    const hasFinished = player.lapTimesMs.length >= snapshot.race.totalLaps;
    const inputs = this.bots.map((bot, i) =>
      i === this.playerIndex && !hasFinished ? localInput : bot.drive(snapshot),
    );
    this.prevSnapshot = snapshot;
    this.currSnapshot = this.world.step(inputs);
    return this.currSnapshot;
  }

  getTick(): number {
    return this.world?.getTick() ?? 0;
  }

  getPreviousSnapshot(): WorldSnapshot {
    return this.prevSnapshot;
  }

  getCurrentSnapshot(): WorldSnapshot {
    return this.currSnapshot;
  }

  dispose(): void {
    this.world?.dispose();
    this.world = null;
  }
}
