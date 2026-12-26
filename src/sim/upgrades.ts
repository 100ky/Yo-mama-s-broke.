export type UpgradeStat = 'sturdy' | 'spring' | 'wheels';

export interface UpgradeLevels {
  readonly sturdy: number;
  readonly spring: number;
  readonly wheels: number;
}

export const MAX_UPGRADE_LEVEL = 4;
export const DEFAULT_UPGRADES: UpgradeLevels = {
  sturdy: 0,
  spring: 0,
  wheels: 0,
};
export const UPGRADE_COSTS: readonly number[] = [60, 130, 220, 350];
export const PRIZE_MONEY: readonly number[] = [120, 70, 35, 15];

export interface CarBuild {
  /** Base max forward speed [m/s]. */
  readonly maxSpeed: number;
  /** Forward acceleration [m/s²]. */
  readonly acceleration: number;
  /** Turning rate [rad/s]. */
  readonly turnRate: number;
  /** Boost duration multiplier. */
  readonly boostScale: number;
  /** Spontaneous wear rate [parts per second while driving]; 0 disables decay. */
  readonly wearPerSecond: number;
  /** Impact magnitude [m/s] above which collisions add wear. */
  readonly impactWearThreshold: number;
  /** Wear added per [m/s] of impact above threshold. */
  readonly impactWearScale: number;
  /** Top speed penalty per detached part [m/s]. */
  readonly partSpeedPenalty: number;
  /** Total health points (životy) before breakdown pit-stop. */
  readonly maxHp: number;
}

/** Legacy clean build used when no explicit upgrade build is passed. */
export const STANDARD_BUILD: CarBuild = {
  maxSpeed: 28,
  acceleration: 26,
  turnRate: 2.3,
  boostScale: 1,
  wearPerSecond: 0,
  impactWearThreshold: 999,
  impactWearScale: 0,
  partSpeedPenalty: 0,
  maxHp: 100,
};

const WEAR_PER_SECOND = [1 / 7.5, 1 / 14, 1 / 26, 1 / 48, 0] as const;
const IMPACT_WEAR_THRESHOLD = [6.5, 8.0, 9.5, 11.5, 13.5] as const;
const IMPACT_WEAR_SCALE = [0.065, 0.05, 0.038, 0.026, 0.016] as const;
const PART_SPEED_PENALTY = [1.45, 1.2, 1.0, 0.85, 0.7] as const;
const MAX_HP = [60, 75, 90, 105, 120] as const;
const MAX_SPEED = [25.6, 27.0, 28.2, 29.4, 30.6] as const;
const ACCELERATION = [23.5, 25.5, 27.5, 29.5, 31.5] as const;
const TURN_RATE = [2.15, 2.28, 2.4, 2.52, 2.64] as const;
const BOOST_SCALE = [1.0, 1.08, 1.16, 1.24, 1.32] as const;

function clampLevel(level: number): number {
  return Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(level)));
}

export function buildFromUpgrades(levels: UpgradeLevels): CarBuild {
  const sturdy = clampLevel(levels.sturdy);
  const spring = clampLevel(levels.spring);
  const wheels = clampLevel(levels.wheels);
  return {
    maxSpeed: MAX_SPEED[spring],
    acceleration: ACCELERATION[spring],
    turnRate: TURN_RATE[wheels],
    boostScale: BOOST_SCALE[wheels],
    wearPerSecond: WEAR_PER_SECOND[sturdy],
    impactWearThreshold: IMPACT_WEAR_THRESHOLD[sturdy],
    impactWearScale: IMPACT_WEAR_SCALE[sturdy],
    partSpeedPenalty: PART_SPEED_PENALTY[sturdy],
    maxHp: MAX_HP[sturdy],
  };
}

/** At start everybody is broke; bots catch up gently as the player upgrades. */
export function botUpgradesForPlayer(levels: UpgradeLevels): UpgradeLevels {
  const total =
    clampLevel(levels.sturdy) +
    clampLevel(levels.spring) +
    clampLevel(levels.wheels);
  const tier = Math.min(2, Math.floor(total / 4));
  return { sturdy: tier, spring: tier, wheels: tier };
}

export function getUpgradeCost(level: number): number | null {
  if (level < 0 || level >= MAX_UPGRADE_LEVEL) return null;
  return UPGRADE_COSTS[level] ?? null;
}

export function getPrizeForPlace(place: number): number {
  return PRIZE_MONEY[place - 1] ?? 15;
}

export function getWealthStatus(levels: UpgradeLevels): {
  title: string;
  note: string;
} {
  const total =
    clampLevel(levels.sturdy) +
    clampLevel(levels.spring) +
    clampLevel(levels.wheels);
  if (total === 0) {
    return { title: 'Máma je na mizině', note: 'Všechno drží jen na izolepě' };
  }
  if (total <= 3) {
    return { title: 'Chudé dítko', note: 'Občas upadne nárazník nebo kolečko' };
  }
  if (total <= 6) {
    return {
      title: 'Už to celkem drží',
      note: 'Sousedovy šroubky dělají divy',
    };
  }
  if (total <= 10) {
    return { title: 'Frajer ze sídliště', note: 'Pružina šlape jak nová' };
  }
  return { title: 'Král pískoviště', note: 'Tuhle káru jen tak nerozbiješ!' };
}

export function sanitizeUpgrades(raw: unknown): UpgradeLevels | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  const { sturdy, spring, wheels } = record;
  if (
    typeof sturdy !== 'number' ||
    typeof spring !== 'number' ||
    typeof wheels !== 'number' ||
    !Number.isFinite(sturdy) ||
    !Number.isFinite(spring) ||
    !Number.isFinite(wheels)
  ) {
    return undefined;
  }
  return {
    sturdy: clampLevel(sturdy),
    spring: clampLevel(spring),
    wheels: clampLevel(wheels),
  };
}
