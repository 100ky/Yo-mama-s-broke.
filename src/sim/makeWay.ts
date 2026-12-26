import { createPrng } from './prng';
import type { Standing } from './standings';
import type { TrackCorner, TrackDefinition } from './track';

export type TrackPieceId =
  | 'turbo-straight'
  | 'chicane'
  | 'jump-ramp'
  | 'open-bridge'
  | 'camel-hills'
  | 'hairpin'
  | 'sky-bend';

export interface TrackPieceMeta {
  readonly id: TrackPieceId;
  readonly name: string;
  readonly note: string;
  readonly tag: string;
  readonly length: number;
}

export const TRACK_PIECES: readonly TrackPieceMeta[] = [
  {
    id: 'turbo-straight',
    name: 'Turbo rovinka',
    note: 'Dlouhá rovinka se zrychlovacím pruhem',
    tag: 'Rychlost',
    length: 44,
  },
  {
    id: 'chicane',
    name: 'Šikana',
    note: 'Rychlé esíčko pro odvážné drifty',
    tag: 'Zatáčky',
    length: 52,
  },
  {
    id: 'jump-ramp',
    name: 'Skokánek',
    note: 'Rozjezd, skok přes propast a tvrdý dopad',
    tag: 'Skok',
    length: 66,
  },
  {
    id: 'open-bridge',
    name: 'Mostík bez svodidel',
    note: 'Vyvýšený most bez zábradlí — shoď soupeře!',
    tag: 'Nebezpečí',
    length: 68,
  },
  {
    id: 'camel-hills',
    name: 'Velbloudí vlny',
    note: 'Dva prudké hupy s turbem na vrcholu',
    tag: 'Vlny',
    length: 72,
  },
  {
    id: 'hairpin',
    name: 'Vlasenka',
    note: 'Hluboká smyčka ideální pro předjíždění',
    tag: 'Drift',
    length: 56,
  },
  {
    id: 'sky-bend',
    name: 'Vyvýšená zatáčka',
    note: 'Zatáčka vysoko na kostkách bez zábradlí',
    tag: 'Riziko',
    length: 72,
  },
];

const PIECE_META_MAP = new Map<TrackPieceId, TrackPieceMeta>(
  TRACK_PIECES.map((meta) => [meta.id, meta]),
);

export const MAX_MAKE_WAY_PIECES = 8;
export const TARGET_SCORE_OPTIONS = [10, 15, 20] as const;
export type TargetScore = (typeof TARGET_SCORE_OPTIONS)[number];
export const DEFAULT_TARGET_SCORE: TargetScore = 15;

export const ROUND_PLACE_POINTS = [4, 3, 2, 1] as const;
export const CHECKPOINT_BONUS_POINTS = 1;
export const NO_FALL_BONUS_POINTS = 1;
export const ROUND_PRIZE_MONEY = [30, 20, 10, 5] as const;
export const TOURNAMENT_PRIZE_MONEY = [150, 90, 45, 20] as const;

const ROAD_HALF_WIDTH = 5;
const START_STRAIGHT = 52;
const HALF_CORRIDOR_Z = 28;
const TURN_RADIUS = 18;
const END_MARGIN = 22;

export function getTrackPieceMeta(id: TrackPieceId): TrackPieceMeta {
  return PIECE_META_MAP.get(id) ?? TRACK_PIECES[0];
}

function buildPieceCorners(
  id: TrackPieceId,
  originX: number,
  originZ: number,
  dirX: 1 | -1,
  outZ: 1 | -1,
): TrackCorner[] {
  const pt = (
    along: number,
    out: number,
    extra: Partial<TrackCorner> = {},
  ): TrackCorner => ({
    x: originX + dirX * along,
    z: originZ + outZ * out,
    ...extra,
  });

  switch (id) {
    case 'turbo-straight':
      return [pt(10, 0, { y: 0, boost: true }), pt(34, 0, { y: 0 })];
    case 'chicane':
      return [
        pt(12, 0, { radius: 9, y: 0 }),
        pt(12, 22, { radius: 9, y: 0 }),
        pt(40, 22, { radius: 9, y: 0 }),
        pt(40, 0, { radius: 9, y: 0 }),
      ];
    case 'jump-ramp':
      return [
        pt(2, 0, { y: 0 }),
        pt(30, 0, { y: 8.5, jump: true }),
        pt(44, 0, { y: 5.0 }),
        pt(64, 0, { y: 0 }),
      ];
    case 'open-bridge':
      return [
        pt(2, 0, { y: 0 }),
        pt(24, 0, { y: 6.5, openSides: true }),
        pt(46, 0, { y: 6.5 }),
        pt(66, 0, { y: 0 }),
      ];
    case 'camel-hills':
      return [
        pt(2, 0, { y: 0 }),
        pt(20, 0, { y: 5.5, boost: true }),
        pt(36, 0, { y: 1.0 }),
        pt(52, 0, { y: 5.5 }),
        pt(70, 0, { y: 0 }),
      ];
    case 'hairpin':
      return [
        pt(12, 0, { radius: 9, y: 0 }),
        pt(12, 34, { radius: 11, y: 0 }),
        pt(44, 34, { radius: 11, y: 0 }),
        pt(44, 0, { radius: 9, y: 0 }),
      ];
    case 'sky-bend':
      return [
        pt(2, 0, { y: 0 }),
        pt(20, 0, { radius: 9, y: 4.5 }),
        pt(20, 26, { radius: 10, y: 7.0, openSides: true }),
        pt(52, 26, { radius: 10, y: 7.0 }),
        pt(52, 0, { radius: 9, y: 4.5 }),
        pt(70, 0, { y: 0 }),
      ];
  }
}

/**
 * Compiles modular Make Way pieces into a valid dual-corridor closed circuit.
 * Even pieces sit on the north corridor (+X), odd pieces on the south (-X)
 * behind the flat start straight.
 */
export function buildMakeWayTrack(
  pieces: readonly TrackPieceId[],
  round = 1,
): TrackDefinition {
  const topPieces: TrackPieceId[] = [];
  const bottomPieces: TrackPieceId[] = [];
  pieces.forEach((piece, index) => {
    if (index % 2 === 0) topPieces.push(piece);
    else bottomPieces.push(piece);
  });

  const sumLength = (list: readonly TrackPieceId[]) =>
    list.reduce((total, id) => total + getTrackPieceMeta(id).length, 0);

  const innerSpan = Math.max(
    sumLength(topPieces),
    START_STRAIGHT + sumLength(bottomPieces),
    64,
  );
  const eastInnerX = innerSpan / 2;
  const westInnerX = -innerSpan / 2;
  const eastX = eastInnerX + END_MARGIN;
  const westX = westInnerX - END_MARGIN;

  const corners: TrackCorner[] = [
    // End of the flat start straight; edge 0 from the east-bottom corner holds the grid
    { x: eastInnerX - START_STRAIGHT, z: HALF_CORRIDOR_Z, y: 0 },
  ];

  // Bottom corridor marches west from the end of the start straight
  let cursorX = eastInnerX - START_STRAIGHT;
  for (const id of bottomPieces) {
    corners.push(...buildPieceCorners(id, cursorX, HALF_CORRIDOR_Z, -1, 1));
    cursorX -= getTrackPieceMeta(id).length;
  }

  // West U-turn
  corners.push(
    { x: westX, z: HALF_CORRIDOR_Z, radius: TURN_RADIUS, y: 0 },
    { x: westX, z: -HALF_CORRIDOR_Z, radius: TURN_RADIUS, y: 0 },
  );

  // Top corridor marches east back toward the finish U-turn
  cursorX = westInnerX;
  for (const id of topPieces) {
    corners.push(...buildPieceCorners(id, cursorX, -HALF_CORRIDOR_Z, 1, -1));
    cursorX += getTrackPieceMeta(id).length;
  }

  // East U-turn leading onto the start straight
  corners.push(
    { x: eastX, z: -HALF_CORRIDOR_Z, radius: TURN_RADIUS, y: 0 },
    { x: eastX, z: HALF_CORRIDOR_Z, radius: TURN_RADIUS, y: 0 },
  );

  return {
    id: `make-way-r${round}-${pieces.length}`,
    name: `Stavba · kolo ${round}`,
    note: 'Vlastní trať z kostek',
    laps: 1,
    roadHalfWidth: ROAD_HALF_WIDTH,
    room: 'playroom',
    corners,
  };
}

export function appendMakeWayPiece(
  pieces: readonly TrackPieceId[],
  next: TrackPieceId,
): readonly TrackPieceId[] {
  const combined = [...pieces, next];
  if (combined.length <= MAX_MAKE_WAY_PIECES) return combined;
  return combined.slice(combined.length - MAX_MAKE_WAY_PIECES);
}

export function rollDraftOptions(
  seed: number,
  recent: readonly TrackPieceId[] = [],
  count = 3,
): readonly TrackPieceId[] {
  const prng = createPrng(seed);
  const last = recent.at(-1);
  const pool = TRACK_PIECES.map(({ id }) => id);
  // Put the very last placed piece last so options stay varied
  const weighted = pool
    .map((id) => ({
      id,
      weight: prng.next() + (id === last ? 0.65 : 0),
    }))
    .sort((a, b) => a.weight - b.weight)
    .map(({ id }) => id);
  return weighted.slice(0, Math.min(count, weighted.length));
}

export function pickBotPiece(
  seed: number,
  recent: readonly TrackPieceId[] = [],
): TrackPieceId {
  return rollDraftOptions(seed, recent, 1)[0];
}

export interface RoundBonuses {
  readonly checkpointLeaderId: string | null;
  readonly rescuedCarIds: readonly string[];
}

export interface RoundScoreEntry {
  readonly id: string;
  readonly place: number;
  readonly placePoints: number;
  readonly checkpointBonus: number;
  readonly noFallBonus: number;
  readonly roundTotal: number;
  readonly prevScore: number;
  readonly newScore: number;
}

export interface RoundScoreResult {
  readonly scores: Readonly<Record<string, number>>;
  readonly breakdown: readonly RoundScoreEntry[];
  readonly winnerId: string | null;
  readonly isTieBreak: boolean;
  readonly tournamentOrder: readonly string[];
}

export function scoreMakeWayRound(
  standings: readonly Standing[],
  prevScores: Readonly<Record<string, number>>,
  bonuses: RoundBonuses,
  targetScore: TargetScore,
): RoundScoreResult {
  const rescued = new Set(bonuses.rescuedCarIds);
  const nextScores: Record<string, number> = { ...prevScores };
  const breakdown: RoundScoreEntry[] = standings.map(({ id }, index) => {
    const place = index + 1;
    const placePoints = ROUND_PLACE_POINTS[index] ?? 1;
    const checkpointBonus =
      bonuses.checkpointLeaderId === id ? CHECKPOINT_BONUS_POINTS : 0;
    const noFallBonus = rescued.has(id) ? 0 : NO_FALL_BONUS_POINTS;
    const roundTotal = placePoints + checkpointBonus + noFallBonus;
    const prevScore = prevScores[id] ?? 0;
    const newScore = prevScore + roundTotal;
    nextScores[id] = newScore;
    return {
      id,
      place,
      placePoints,
      checkpointBonus,
      noFallBonus,
      roundTotal,
      prevScore,
      newScore,
    };
  });

  const roundPlaceById = new Map(
    breakdown.map((entry) => [entry.id, entry.place]),
  );
  const tournamentOrder = [...Object.keys(nextScores)].sort((a, b) => {
    const diff = (nextScores[b] ?? 0) - (nextScores[a] ?? 0);
    if (diff !== 0) return diff;
    return (roundPlaceById.get(a) ?? 99) - (roundPlaceById.get(b) ?? 99);
  });

  const topId = tournamentOrder[0] ?? null;
  const secondId = tournamentOrder[1] ?? null;
  const topScore = topId ? (nextScores[topId] ?? 0) : 0;
  const secondScore = secondId ? (nextScores[secondId] ?? 0) : -1;
  const tiedAtTop = secondId !== null && topScore === secondScore;
  const reachedTarget = topScore >= targetScore;

  return {
    scores: nextScores,
    breakdown,
    winnerId: reachedTarget && !tiedAtTop ? topId : null,
    isTieBreak: reachedTarget && tiedAtTop,
    tournamentOrder,
  };
}

export function getRoundPrizeForPlace(place: number): number {
  return ROUND_PRIZE_MONEY[place - 1] ?? 5;
}

export function getTournamentPrizeForPlace(place: number): number {
  return TOURNAMENT_PRIZE_MONEY[place - 1] ?? 20;
}
