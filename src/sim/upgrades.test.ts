import { describe, expect, it } from 'vitest';
import {
  botUpgradesForPlayer,
  buildFromUpgrades,
  DEFAULT_UPGRADES,
  getPrizeForPlace,
  getUpgradeCost,
  getWealthStatus,
  MAX_UPGRADE_LEVEL,
  STANDARD_BUILD,
  sanitizeUpgrades,
} from './upgrades';

describe('upgrades', () => {
  it('pays prize money according to finishing place', () => {
    expect(getPrizeForPlace(1)).toBe(120);
    expect(getPrizeForPlace(2)).toBe(70);
    expect(getPrizeForPlace(3)).toBe(35);
    expect(getPrizeForPlace(4)).toBe(15);
    expect(getPrizeForPlace(8)).toBe(15);
  });

  it('returns upgrade costs up to max level and null beyond', () => {
    expect(getUpgradeCost(0)).toBe(60);
    expect(getUpgradeCost(MAX_UPGRADE_LEVEL - 1)).toBe(350);
    expect(getUpgradeCost(MAX_UPGRADE_LEVEL)).toBeNull();
  });

  it('scales speed, turn rate, boost, and breakage cleanly', () => {
    const broke = buildFromUpgrades(DEFAULT_UPGRADES);
    const rich = buildFromUpgrades({
      sturdy: MAX_UPGRADE_LEVEL,
      spring: MAX_UPGRADE_LEVEL,
      wheels: MAX_UPGRADE_LEVEL,
    });
    expect(broke.wearPerSecond).toBeGreaterThan(0);
    expect(rich.wearPerSecond).toBe(0);
    expect(rich.maxSpeed).toBeGreaterThan(broke.maxSpeed);
    expect(rich.acceleration).toBeGreaterThan(broke.acceleration);
    expect(rich.turnRate).toBeGreaterThan(broke.turnRate);
    expect(rich.boostScale).toBeGreaterThan(broke.boostScale);
    expect(rich.impactWearThreshold).toBeGreaterThan(broke.impactWearThreshold);
    expect(broke.maxHp).toBe(60);
    expect(rich.maxHp).toBe(120);
    expect(STANDARD_BUILD.wearPerSecond).toBe(0);
  });

  it('keeps bots broke at the start and scales them gently later', () => {
    expect(botUpgradesForPlayer(DEFAULT_UPGRADES)).toEqual(DEFAULT_UPGRADES);
    expect(botUpgradesForPlayer({ sturdy: 4, spring: 4, wheels: 4 })).toEqual({
      sturdy: 2,
      spring: 2,
      wheels: 2,
    });
  });

  it('describes wealth status and validates persisted upgrades', () => {
    expect(getWealthStatus(DEFAULT_UPGRADES).title).toBe('Máma je na mizině');
    expect(getWealthStatus({ sturdy: 4, spring: 4, wheels: 4 }).title).toBe(
      'Král pískoviště',
    );
    expect(sanitizeUpgrades({ sturdy: 2, spring: 9, wheels: -1 })).toEqual({
      sturdy: 2,
      spring: 4,
      wheels: 0,
    });
    expect(sanitizeUpgrades({ sturdy: 'bad', spring: 1, wheels: 1 })).toBe(
      undefined,
    );
    expect(sanitizeUpgrades(null)).toBeUndefined();
  });
});
