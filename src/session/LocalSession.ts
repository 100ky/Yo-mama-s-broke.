import { BotController, type BotSkill } from '../sim/BotController';
import type { RacerDefinition } from '../sim/racers';
import { SimulationWorld } from '../sim/SimulationWorld';
import type { Track } from '../sim/track';
import type { InputCommand, WorldSnapshot } from '../sim/types';
import type { CarBuild } from '../sim/upgrades';
import type { SessionDriver } from './SessionDriver';

const EMPTY_SNAPSHOT: WorldSnapshot = {
  tick: 0,
  race: { totalLaps: 0, countdownTicks: 0, timeMs: 0 },
  cars: [],
  pickups: [],
  hazards: [],
};

/** Drives a human player's car after the finish. */
const CO_DRIVER: BotSkill = { pace: 26, lane: 0 };

function asCommandList(
  localInput: InputCommand | readonly InputCommand[],
): readonly InputCommand[] {
  return Array.isArray(localInput) ? localInput : [localInput as InputCommand];
}

/** Race of one or two local players against bots. */
export class LocalSession implements SessionDriver {
  private readonly track: Track;
  private readonly racers: readonly RacerDefinition[];
  private readonly playerIndices: readonly number[];
  private readonly seed: number;
  private readonly builds?: readonly CarBuild[];
  private races = 0;
  private world: SimulationWorld | null = null;
  private bots: readonly BotController[] = [];
  private prevSnapshot = EMPTY_SNAPSHOT;
  private currSnapshot = EMPTY_SNAPSHOT;

  constructor(
    track: Track,
    racers: readonly RacerDefinition[],
    seed = 1,
    builds?: readonly CarBuild[],
  ) {
    this.track = track;
    this.racers = racers;
    this.playerIndices = racers.flatMap(({ bot }, i) => (bot ? [] : [i]));
    this.seed = seed;
    this.builds = builds;
  }

  async init(): Promise<void> {
    if (this.world) return;
    const carIds = this.racers.map(({ id }) => id);
    this.lineUp(
      await SimulationWorld.create(this.track, carIds, this.seed, this.builds),
    );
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
        this.playerIndices,
      );
    });
    this.races += 1;
    this.prevSnapshot = world.getSnapshot();
    this.currSnapshot = this.prevSnapshot;
  }

  step(localInput: InputCommand | readonly InputCommand[]): WorldSnapshot {
    if (!this.world) {
      throw new Error('LocalSession.step() called before init()');
    }
    const commands = asCommandList(localInput);
    const snapshot = this.currSnapshot;
    const inputs = this.bots.map((bot, i) => {
      const slot = this.playerIndices.indexOf(i);
      const hasFinished =
        snapshot.cars[i].lapTimesMs.length >= snapshot.race.totalLaps;
      if (slot >= 0 && commands[slot] && !hasFinished) {
        return commands[slot];
      }
      return bot.drive(snapshot);
    });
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
