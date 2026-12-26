import { create } from 'zustand';
import {
  bindKey,
  type ControlAction,
  DEFAULT_KEY_BINDINGS,
  type PlayerId,
  type PlayerKeyBindings,
} from '../input/keyBindings';
import {
  appendMakeWayPiece,
  buildMakeWayTrack,
  DEFAULT_TARGET_SCORE,
  getRoundPrizeForPlace,
  getTournamentPrizeForPlace,
  pickBotPiece,
  type RoundBonuses,
  type RoundScoreEntry,
  rollDraftOptions,
  scoreMakeWayRound,
  type TargetScore,
  type TrackPieceId,
} from '../sim/makeWay';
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

export type GamePhase = 'menu' | 'building' | 'racing' | 'paused' | 'finished';
export type GameMode = 'classic' | 'make-way';

export interface MakeWayState {
  round: number;
  targetScore: TargetScore;
  pieces: readonly TrackPieceId[];
  scores: Readonly<Record<string, number>>;
  draftOptions: readonly TrackPieceId[];
  draftTurn: 1 | 2;
  draftSeed: number;
  botAddedPiece: TrackPieceId | null;
  lastRound: readonly RoundScoreEntry[];
  roundPayout: number;
  tournamentBonus: number;
  winnerId: string | null;
  isTieBreak: boolean;
  tournamentOrder: readonly string[];
}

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
  /** Saved classic track so toggling modes keeps the player's pick. */
  classicTrack: TrackDefinition;
  gameMode: GameMode;
  makeWayTargetScore: TargetScore;
  makeWay: MakeWayState | null;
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
  setGameMode: (mode: GameMode) => void;
  setMakeWayTargetScore: (score: TargetScore) => void;
  pickDraftPiece: (pieceId: TrackPieceId) => void;
  nextMakeWayRound: () => void;
  startRace: () => void;
  togglePause: () => void;
  completeLap: (lapMs: number, player?: 1 | 2) => void;
  /** Opens the results; called again whenever another racer arrives. */
  finishRace: (standings: readonly Standing[], bonuses?: RoundBonuses) => void;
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

const initialClassicTrack =
  TRACKS.find(({ id }) => id === save.trackId) ?? TRACKS[0];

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
  classicTrack: initialClassicTrack,
  gameMode: 'classic',
  makeWayTargetScore: DEFAULT_TARGET_SCORE,
  makeWay: null,
  track: initialClassicTrack,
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
  pickTrack: (track) => set({ classicTrack: track, track }),
  setGameMode: (mode) =>
    set((state) => ({
      gameMode: mode,
      makeWay: null,
      track:
        mode === 'make-way' ? buildMakeWayTrack([], 1) : state.classicTrack,
    })),
  setMakeWayTargetScore: (score) => set({ makeWayTargetScore: score }),
  pickDraftPiece: (pieceId) =>
    set((state) => {
      const { makeWay, playerCount, upgrades } = state;
      if (!makeWay) return state;
      const nextPieces = appendMakeWayPiece(makeWay.pieces, pieceId);
      const nextSeed = makeWay.draftSeed + 1;

      // In 2-player mode both humans add a piece each round
      if (playerCount === 2 && makeWay.draftTurn === 1) {
        return {
          makeWay: {
            ...makeWay,
            pieces: nextPieces,
            draftTurn: 2,
            draftSeed: nextSeed,
            draftOptions: rollDraftOptions(nextSeed * 31 + 7, nextPieces, 3),
          },
          track: buildMakeWayTrack(nextPieces, makeWay.round),
        };
      }

      const maxHp = buildFromUpgrades(upgrades).maxHp;
      return {
        phase: 'racing',
        track: buildMakeWayTrack(nextPieces, makeWay.round),
        raceId: state.raceId + 1,
        makeWay: {
          ...makeWay,
          pieces: nextPieces,
          draftSeed: nextSeed,
          lastRound: [],
          roundPayout: 0,
          tournamentBonus: 0,
        },
        speedKmh: 0,
        isDrifting: false,
        countdown: Math.ceil(COUNTDOWN_TICKS * FIXED_DT),
        lapTimeMs: 0,
        place: state.racers.length - (playerCount === 2 ? 1 : 0),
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
  nextMakeWayRound: () =>
    set((state) => {
      const { makeWay, playerCount } = state;
      if (!makeWay) return state;
      const nextRound = makeWay.round + 1;
      let nextPieces = makeWay.pieces;
      let nextSeed = makeWay.draftSeed + 13;
      let botAddedPiece: TrackPieceId | null = null;
      // In 1P mode a bot adds an extra piece on even rounds so the track grows quickly
      if (playerCount === 1 && nextRound % 2 === 0) {
        botAddedPiece = pickBotPiece(nextSeed * 17 + nextRound, nextPieces);
        nextPieces = appendMakeWayPiece(nextPieces, botAddedPiece);
        nextSeed += 1;
      }
      return {
        phase: 'building',
        track: buildMakeWayTrack(nextPieces, nextRound),
        makeWay: {
          ...makeWay,
          round: nextRound,
          pieces: nextPieces,
          draftTurn: 1,
          draftSeed: nextSeed,
          draftOptions: rollDraftOptions(
            nextSeed * 31 + nextRound,
            nextPieces,
            3,
          ),
          botAddedPiece,
          lastRound: [],
          roundPayout: 0,
          tournamentBonus: 0,
        },
        standings: [],
        lapTimesMs: [],
        p2LapTimesMs: [],
        lastPayout: 0,
      };
    }),
  startRace: () =>
    set((state) => {
      const maxHp = buildFromUpgrades(state.upgrades).maxHp;
      if (state.gameMode === 'make-way') {
        const scores: Record<string, number> = {};
        for (const racer of state.racers) {
          scores[racer.id] = 0;
        }
        const draftSeed = (state.raceId + 1) * 97 + 3;
        return {
          phase: 'building',
          raceId: state.raceId + 1,
          track: buildMakeWayTrack([], 1),
          makeWay: {
            round: 1,
            targetScore: state.makeWayTargetScore,
            pieces: [],
            scores,
            draftOptions: rollDraftOptions(draftSeed, [], 3),
            draftTurn: 1,
            draftSeed,
            botAddedPiece: null,
            lastRound: [],
            roundPayout: 0,
            tournamentBonus: 0,
            winnerId: null,
            isTieBreak: false,
            tournamentOrder: state.racers.map(({ id }) => id),
          },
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
      }
      return {
        phase: 'racing',
        raceId: state.raceId + 1,
        makeWay: null,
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
      const {
        gameMode,
        track,
        lapTimesMs,
        p2LapTimesMs,
        bestLapsMs,
        isNewRecord,
      } = state;
      const bestLapMs = gameMode === 'classic' ? getBestLapMs(state) : null;
      const isRecord =
        gameMode === 'classic' && (bestLapMs === null || lapMs < bestLapMs);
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
  finishRace: (standings, bonuses) =>
    set((state) => {
      if (state.gameMode === 'make-way' && state.makeWay) {
        if (state.payoutAwardedRaceId === state.raceId) {
          return { phase: 'finished', standings };
        }
        const safeBonuses: RoundBonuses = bonuses ?? {
          checkpointLeaderId: null,
          rescuedCarIds: [],
        };
        const scored = scoreMakeWayRound(
          standings,
          state.makeWay.scores,
          safeBonuses,
          state.makeWay.targetScore,
        );
        const humanIds =
          state.playerCount === 2
            ? [PLAYER_CAR_ID, SECOND_PLAYER_CAR_ID]
            : [PLAYER_CAR_ID];
        const humanPlaces = standings.flatMap(({ id }, i) =>
          humanIds.includes(id) ? [i + 1] : [],
        );
        const bestPlace =
          humanPlaces.length > 0 ? Math.min(...humanPlaces) : standings.length;
        const roundPayout = getRoundPrizeForPlace(bestPlace);
        const humanTourPlaces = scored.tournamentOrder.flatMap((id, i) =>
          humanIds.includes(id) ? [i + 1] : [],
        );
        const bestTourPlace =
          humanTourPlaces.length > 0
            ? Math.min(...humanTourPlaces)
            : scored.tournamentOrder.length;
        const tournamentBonus = scored.winnerId
          ? getTournamentPrizeForPlace(bestTourPlace)
          : 0;
        const totalPayout = roundPayout + tournamentBonus;
        return {
          phase: 'finished',
          standings,
          makeWay: {
            ...state.makeWay,
            scores: scored.scores,
            lastRound: scored.breakdown,
            roundPayout,
            tournamentBonus,
            winnerId: scored.winnerId,
            isTieBreak: scored.isTieBreak,
            tournamentOrder: scored.tournamentOrder,
          },
          money: state.money + totalPayout,
          lastPayout: totalPayout,
          payoutAwardedRaceId: state.raceId,
        };
      }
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
        makeWay: null,
        track:
          state.gameMode === 'make-way'
            ? buildMakeWayTrack([], 1)
            : state.classicTrack,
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
    classicTrack,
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
    classicTrack !== previous.classicTrack ||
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
      trackId: classicTrack.id,
      playerCount,
      keyBindings,
      money,
      upgrades,
    });
  }
});
