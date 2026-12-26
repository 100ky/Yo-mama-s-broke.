import { create } from 'zustand';
import {
  bindKey,
  type ControlAction,
  DEFAULT_KEY_BINDINGS,
  type PlayerId,
  type PlayerKeyBindings,
} from '../input/keyBindings';
import {
  lineUpRacers,
  type RacerDefinition,
  TOYS,
  type ToyKind,
} from '../sim/racers';
import type { Standing } from '../sim/standings';
import type { TrackDefinition } from '../sim/track';
import { TRACKS } from '../sim/tracks';
import {
  COUNTDOWN_TICKS,
  FIXED_DT,
  type ItemKind,
  PLAYER_CAR_ID,
  SECOND_PLAYER_CAR_ID,
} from '../sim/types';
import {
  buildFromUpgrades,
  DEFAULT_UPGRADES,
  getPrizeForPlace,
  getUpgradeCost,
  type UpgradeLevels,
  type UpgradeStat,
} from '../sim/upgrades';
import { loadSave, writeSave } from './saveStorage';

export type GamePhase = 'menu' | 'racing' | 'paused' | 'finished';

export interface GameTelemetry {
  speedKmh: number;
  isDrifting: boolean;
  fps: number;
  /**
   * Seconds left until GO, 0 once the race is running. The toys are only being
   * put on the grid before the last three.
   */
  countdown: number;
  /** Running time of the current lap. */
  lapTimeMs: number;
  /** Current place of the player, 1 for the leader. */
  place: number;
  isWrongWay: boolean;
  heldItem?: ItemKind | null;
  isBoosting?: boolean;
  damageMask?: number;
  hp?: number;
  maxHp?: number;
  wear?: number;
  p2SpeedKmh?: number;
  p2IsDrifting?: boolean;
  p2LapTimeMs?: number;
  p2Place?: number;
  p2IsWrongWay?: boolean;
  p2HeldItem?: ItemKind | null;
  p2IsBoosting?: boolean;
  p2DamageMask?: number;
  p2Hp?: number;
  p2MaxHp?: number;
  p2Wear?: number;
}

export interface GameStoreState {
  phase: GamePhase;
  speedKmh: number;
  isDrifting: boolean;
  fps: number;
  countdown: number;
  lapTimeMs: number;
  place: number;
  isWrongWay: boolean;
  heldItem: ItemKind | null;
  isBoosting: boolean;
  damageMask: number;
  hp: number;
  maxHp: number;
  wear: number;
  p2SpeedKmh: number;
  p2IsDrifting: boolean;
  p2LapTimeMs: number;
  p2Place: number;
  p2IsWrongWay: boolean;
  p2HeldItem: ItemKind | null;
  p2IsBoosting: boolean;
  p2DamageMask: number;
  p2Hp: number;
  p2MaxHp: number;
  p2Wear: number;
  muted: boolean;
  /** Wallet balance earned by finishing races [Kč]. */
  money: number;
  /** Shared garage upgrade levels; everyone starts broke (0/0/0). */
  upgrades: UpgradeLevels;
  /** Prize money paid out for the just-finished race. */
  lastPayout: number;
  /** Guards against paying prize money twice when bots finish later. */
  payoutAwardedRaceId: number;
  /** Number of local human players on PC. */
  playerCount: 1 | 2;
  /** Selected toy for player 2 (used in 2-player mode). */
  secondToy: ToyKind;
  /** Which player picked a toy most recently (shown in the menu portrait). */
  lastPickedPlayer: 1 | 2;
  keyBindings: PlayerKeyBindings;
  /** The picked track, which the engine shows. */
  track: TrackDefinition;
  /** Everybody in the race, in grid order; human players have their picked toys. */
  racers: readonly RacerDefinition[];
  /** Changes when the toys go back to the grid, which the engine takes care of. */
  raceId: number;
  /** Laps completed in the current race. */
  lapTimesMs: readonly number[];
  /** Last lap against the record it had to beat; null if there was none. */
  lastLapDeltaMs: number | null;
  p2LapTimesMs: readonly number[];
  p2LastLapDeltaMs: number | null;
  /** Saved records by the id of the track; getBestLapMs picks the current one. */
  bestLapsMs: Readonly<Record<string, number>>;
  /** The current race has set the record. */
  isNewRecord: boolean;
  /** Results from the winner to the last racer, empty until all humans finish. */
  standings: readonly Standing[];
  buyUpgrade: (stat: UpgradeStat) => boolean;
  resetProgress: () => void;
  setPlayerCount: (count: 1 | 2) => void;
  pickToy: (toy: ToyKind) => void;
  pickSecondToy: (toy: ToyKind) => void;
  bindControlKey: (
    player: PlayerId,
    action: ControlAction,
    code: string,
  ) => void;
  resetKeyBindings: () => void;
  pickTrack: (track: TrackDefinition) => void;
  startRace: () => void;
  togglePause: () => void;
  completeLap: (lapMs: number, player?: 1 | 2) => void;
  /** Opens the results; called again whenever another racer arrives. */
  finishRace: (standings: readonly Standing[]) => void;
  returnToMenu: () => void;
  setTelemetry: (telemetry: GameTelemetry) => void;
  toggleMuted: () => void;
}

/** Record of the picked track [ms], null as long as there is none. */
export function getBestLapMs({
  track,
  bestLapsMs,
}: GameStoreState): number | null {
  return bestLapsMs[track.id] ?? null;
}

export function getPlayerToy({ racers }: GameStoreState): ToyKind {
  return racers.find(({ id }) => id === PLAYER_CAR_ID)?.toy ?? TOYS[0].kind;
}

export function getSecondPlayerToy({ secondToy }: GameStoreState): ToyKind {
  return secondToy;
}

function buildRacers(
  playerCount: 1 | 2,
  firstToy: ToyKind,
  secondToy: ToyKind,
): readonly RacerDefinition[] {
  return playerCount === 2
    ? lineUpRacers(firstToy, secondToy)
    : lineUpRacers(firstToy);
}

const save = loadSave();
const savedToy = TOYS.find(({ kind }) => kind === save.toy) ?? TOYS[0];
const savedToy2 =
  TOYS.find(({ kind }) => kind === save.toy2 && kind !== savedToy.kind) ??
  TOYS.find(({ kind }) => kind !== savedToy.kind) ??
  TOYS[1];
const savedPlayerCount: 1 | 2 = save.playerCount === 2 ? 2 : 1;

export const useGameStore = create<GameStoreState>((set, get) => ({
  phase: 'menu',
  speedKmh: 0,
  isDrifting: false,
  fps: 0,
  countdown: 0,
  lapTimeMs: 0,
  place: TOYS.length,
  isWrongWay: false,
  heldItem: null,
  isBoosting: false,
  damageMask: 0,
  hp: buildFromUpgrades(save.upgrades ?? DEFAULT_UPGRADES).maxHp,
  maxHp: buildFromUpgrades(save.upgrades ?? DEFAULT_UPGRADES).maxHp,
  wear: 0,
  p2SpeedKmh: 0,
  p2IsDrifting: false,
  p2LapTimeMs: 0,
  p2Place: TOYS.length,
  p2IsWrongWay: false,
  p2HeldItem: null,
  p2IsBoosting: false,
  p2DamageMask: 0,
  p2Hp: buildFromUpgrades(save.upgrades ?? DEFAULT_UPGRADES).maxHp,
  p2MaxHp: buildFromUpgrades(save.upgrades ?? DEFAULT_UPGRADES).maxHp,
  p2Wear: 0,
  muted: save.muted,
  money: save.money ?? 0,
  upgrades: save.upgrades ?? DEFAULT_UPGRADES,
  lastPayout: 0,
  payoutAwardedRaceId: -1,
  playerCount: savedPlayerCount,
  secondToy: savedToy2.kind,
  lastPickedPlayer: 1,
  keyBindings: save.keyBindings ?? DEFAULT_KEY_BINDINGS,
  track: TRACKS.find(({ id }) => id === save.trackId) ?? TRACKS[0],
  racers: buildRacers(savedPlayerCount, savedToy.kind, savedToy2.kind),
  raceId: 0,
  lapTimesMs: [],
  lastLapDeltaMs: null,
  p2LapTimesMs: [],
  p2LastLapDeltaMs: null,
  bestLapsMs: save.bestLapsMs,
  isNewRecord: false,
  standings: [],
  buyUpgrade: (stat) => {
    const { money, upgrades } = get();
    const cost = getUpgradeCost(upgrades[stat]);
    if (cost === null || money < cost) return false;
    set({
      money: money - cost,
      upgrades: { ...upgrades, [stat]: upgrades[stat] + 1 },
    });
    return true;
  },
  resetProgress: () => set({ money: 0, upgrades: DEFAULT_UPGRADES }),
  setPlayerCount: (count) =>
    set((state) => {
      if (state.playerCount === count) return state;
      const p1Toy = getPlayerToy(state);
      return {
        playerCount: count,
        lastPickedPlayer: count,
        racers: buildRacers(count, p1Toy, state.secondToy),
      };
    }),
  pickToy: (toy) =>
    set((state) => {
      const previousP1 = getPlayerToy(state);
      const nextP2 = toy === state.secondToy ? previousP1 : state.secondToy;
      return {
        secondToy: nextP2,
        lastPickedPlayer: 1,
        racers: buildRacers(state.playerCount, toy, nextP2),
      };
    }),
  pickSecondToy: (toy) =>
    set((state) => {
      const currentP1 = getPlayerToy(state);
      const nextP1 = toy === currentP1 ? state.secondToy : currentP1;
      return {
        secondToy: toy,
        lastPickedPlayer: 2,
        racers:
          state.playerCount === 2
            ? buildRacers(2, nextP1, toy)
            : buildRacers(1, nextP1, toy),
      };
    }),
  bindControlKey: (player, action, code) =>
    set((state) => {
      const next = bindKey(state.keyBindings, player, action, code);
      return next === state.keyBindings ? state : { keyBindings: next };
    }),
  resetKeyBindings: () => set({ keyBindings: DEFAULT_KEY_BINDINGS }),
  pickTrack: (track) => set({ track }),
  startRace: () =>
    set((state) => {
      const maxHp = buildFromUpgrades(state.upgrades).maxHp;
      return {
        phase: 'racing',
        raceId: state.raceId + 1,
        speedKmh: 0,
        isDrifting: false,
        countdown: Math.ceil(COUNTDOWN_TICKS * FIXED_DT),
        lapTimeMs: 0,
        place: state.racers.length - (state.playerCount === 2 ? 1 : 0),
        isWrongWay: false,
        heldItem: null,
        isBoosting: false,
        damageMask: 0,
        hp: maxHp,
        maxHp,
        wear: 0,
        p2SpeedKmh: 0,
        p2IsDrifting: false,
        p2LapTimeMs: 0,
        p2Place: state.racers.length,
        p2IsWrongWay: false,
        p2HeldItem: null,
        p2IsBoosting: false,
        p2DamageMask: 0,
        p2Hp: maxHp,
        p2MaxHp: maxHp,
        p2Wear: 0,
        lapTimesMs: [],
        lastLapDeltaMs: null,
        p2LapTimesMs: [],
        p2LastLapDeltaMs: null,
        lastPayout: 0,
        isNewRecord: false,
        standings: [],
      };
    }),
  togglePause: () =>
    set((state) => {
      if (state.phase === 'racing') return { phase: 'paused' };
      if (state.phase === 'paused') return { phase: 'racing' };
      return state;
    }),
  completeLap: (lapMs, player = 1) =>
    set((state) => {
      const { track, lapTimesMs, p2LapTimesMs, bestLapsMs, isNewRecord } =
        state;
      const bestLapMs = getBestLapMs(state);
      const isRecord = bestLapMs === null || lapMs < bestLapMs;
      const deltaMs = bestLapMs === null ? null : lapMs - bestLapMs;
      return {
        ...(player === 2
          ? {
              p2LapTimesMs: [...p2LapTimesMs, lapMs],
              p2LastLapDeltaMs: deltaMs,
            }
          : {
              lapTimesMs: [...lapTimesMs, lapMs],
              lastLapDeltaMs: deltaMs,
            }),
        bestLapsMs: isRecord
          ? { ...bestLapsMs, [track.id]: lapMs }
          : bestLapsMs,
        isNewRecord: isNewRecord || isRecord,
      };
    }),
  finishRace: (standings) =>
    set((state) => {
      if (state.payoutAwardedRaceId === state.raceId) {
        return { phase: 'finished', standings };
      }
      const humanPlaces = standings.flatMap(({ id }, i) =>
        id === PLAYER_CAR_ID ||
        (state.playerCount === 2 && id === SECOND_PLAYER_CAR_ID)
          ? [i + 1]
          : [],
      );
      const bestPlace =
        humanPlaces.length > 0 ? Math.min(...humanPlaces) : standings.length;
      const payout = getPrizeForPlace(bestPlace);
      return {
        phase: 'finished',
        standings,
        money: state.money + payout,
        lastPayout: payout,
        payoutAwardedRaceId: state.raceId,
      };
    }),
  returnToMenu: () =>
    set((state) => {
      const maxHp = buildFromUpgrades(state.upgrades).maxHp;
      return {
        phase: 'menu',
        raceId: state.raceId + 1,
        speedKmh: 0,
        isDrifting: false,
        heldItem: null,
        isBoosting: false,
        damageMask: 0,
        hp: maxHp,
        maxHp,
        wear: 0,
        p2SpeedKmh: 0,
        p2IsDrifting: false,
        p2LapTimeMs: 0,
        p2IsWrongWay: false,
        p2HeldItem: null,
        p2IsBoosting: false,
        p2DamageMask: 0,
        p2Hp: maxHp,
        p2MaxHp: maxHp,
        p2Wear: 0,
        fps: 0,
      };
    }),
  setTelemetry: (telemetry) => set(telemetry),
  toggleMuted: () => set((state) => ({ muted: !state.muted })),
}));

useGameStore.subscribe((state, previous) => {
  const {
    bestLapsMs,
    muted,
    racers,
    track,
    playerCount,
    secondToy,
    keyBindings,
    money,
    upgrades,
  } = state;
  if (
    bestLapsMs !== previous.bestLapsMs ||
    muted !== previous.muted ||
    racers !== previous.racers ||
    track !== previous.track ||
    playerCount !== previous.playerCount ||
    secondToy !== previous.secondToy ||
    keyBindings !== previous.keyBindings ||
    money !== previous.money ||
    upgrades !== previous.upgrades
  ) {
    writeSave({
      version: 2,
      bestLapsMs,
      muted,
      toy: getPlayerToy(state),
      toy2: secondToy,
      trackId: track.id,
      playerCount,
      keyBindings,
      money,
      upgrades,
    });
  }
});
