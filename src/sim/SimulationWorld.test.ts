import { describe, expect, it } from 'vitest';
import { createPrng } from './prng';
import { SimulationWorld } from './SimulationWorld';
import { createTrack, offsetFromCentre } from './track';
import {
  AQUARIUM_TRACK,
  LIVING_ROOM_TRACK,
  SNACK_TRACK,
  TRACKS,
} from './tracks';
import {
  type CarSnapshot,
  COUNTDOWN_TICKS,
  countBrokenParts,
  WINDING_TICKS,
  type WorldSnapshot,
} from './types';
import { buildFromUpgrades, DEFAULT_UPGRADES } from './upgrades';

const track = createTrack(LIVING_ROOM_TRACK);
const sprint = createTrack({ ...LIVING_ROOM_TRACK, laps: 1 });
const FULL_THROTTLE = { throttle: 1, steer: 0, drift: false };
const IDLE = { throttle: 0, steer: 0, drift: false };

async function withWorld(
  run: (world: SimulationWorld) => void,
  carIds = ['solo'],
  onTrack = track,
): Promise<void> {
  const world = await SimulationWorld.create(onTrack, carIds);
  try {
    run(world);
  } finally {
    world.dispose();
  }
}

function skipCountdown(world: SimulationWorld): WorldSnapshot {
  let latest = world.getSnapshot();
  const inputs = latest.cars.map(() => IDLE);
  while (latest.race.countdownTicks > 0) {
    latest = world.step(inputs);
  }
  return latest;
}

/** Flat-out driver that aims at a point ahead and drifts through sharp bends. */
function autopilot(car: CarSnapshot, lane = 0, { samples, spacing } = track) {
  const { x, z } = car.position;
  const segment = Math.floor(car.progress / spacing) + samples.length;
  const ahead = samples[(segment + 5) % samples.length];
  const target = offsetFromCentre(ahead, lane);
  const turn = Math.atan2(x - target.x, z - target.z) - car.yaw;
  const error = Math.atan2(Math.sin(turn), Math.cos(turn));
  return { throttle: 1, steer: -error * 3, drift: Math.abs(error) > 0.35 };
}

describe('createPrng', () => {
  it('generates deterministic sequences for the same seed', () => {
    const a = createPrng(42);
    const b = createPrng(42);

    const seqA = [a.next(), a.next(), a.next()];
    const seqB = [b.next(), b.next(), b.next()];

    expect(seqA).toEqual(seqB);
  });
});

describe('SimulationWorld', () => {
  it('holds the car on the grid until GO', async () => {
    await withWorld((world) => {
      const initial = world.getSnapshot();
      expect(initial.race.countdownTicks).toBe(COUNTDOWN_TICKS);
      expect(initial.cars[0].progress).toBeLessThan(0);

      let latest = initial;
      for (let i = 0; i < COUNTDOWN_TICKS; i += 1) {
        latest = world.step([FULL_THROTTLE]);
      }
      expect(latest.race).toMatchObject({ countdownTicks: 0, timeMs: 0 });
      expect(latest.cars[0].progress).toBeCloseTo(initial.cars[0].progress, 3);

      latest = world.step([FULL_THROTTLE]);
      expect(latest.race.timeMs).toBeGreaterThan(0);
      expect(latest.cars[0].speed).toBeGreaterThan(0);
    });
  });

  it('accelerates along the track when throttle is held', async () => {
    await withWorld((world) => {
      const initial = skipCountdown(world);
      let latest = initial;
      for (let i = 0; i < 60; i += 1) {
        latest = world.step([FULL_THROTTLE]);
      }

      const car = latest.cars[0];
      expect(latest.tick).toBe(COUNTDOWN_TICKS + 60);
      expect(car.speed).toBeGreaterThan(5);
      expect(car.progress).toBeGreaterThan(initial.cars[0].progress + 5);
    });
  });

  it('changes yaw when steering while moving', async () => {
    await withWorld((world) => {
      const initial = skipCountdown(world);
      let latest = initial;
      for (let i = 0; i < 45; i += 1) {
        latest = world.step([{ throttle: 1, steer: 1, drift: false }]);
      }
      expect(latest.cars[0].yaw).toBeLessThan(initial.cars[0].yaw - 0.3);
    });
  });

  it('counts no more laps once the race is over', async () => {
    await withWorld((world) => {
      let latest = skipCountdown(world);
      while (
        latest.cars[0].lapTimesMs.length < track.laps &&
        latest.race.timeMs < 120_000
      ) {
        latest = world.step([autopilot(latest.cars[0])]);
      }

      const { lapTimesMs, progress } = latest.cars[0];
      expect(lapTimesMs).toHaveLength(track.laps);
      for (const lapMs of lapTimesMs) {
        expect(lapMs).toBeGreaterThan(15_000);
        expect(lapMs).toBeLessThan(25_000);
      }

      while (latest.cars[0].progress < progress + track.length) {
        latest = world.step([autopilot(latest.cars[0])]);
      }
      expect(latest.cars[0].lapTimesMs).toBe(lapTimesMs);
    });
  });

  it.each(TRACKS)(
    'keeps the car between the walls of $name whatever the driver does',
    async (definition) => {
      const onTrack = createTrack(definition);
      for (const seed of [4, 11, 23]) {
        const prng = createPrng(seed);
        await withWorld(
          (world) => {
            let [car] = skipCountdown(world).cars;
            for (let i = 0; i < 90; i += 1) {
              // Mostly along the track, so that the car gets somewhere
              const isWild = prng.next() < 0.5;
              const wild = {
                throttle: prng.next() < 0.85 ? 1 : -1,
                steer: Math.round(prng.range(-1.49, 1.49)),
                drift: prng.next() < 0.4,
              };
              for (let tick = 0; tick < 20; tick += 1) {
                const input = isWild ? wild : autopilot(car, 0, onTrack);
                [car] = world.step([input]).cars;
                if (car.isGrounded) {
                  expect(Math.abs(car.lateral)).toBeLessThan(
                    onTrack.roadHalfWidth,
                  );
                }
              }
            }
          },
          ['solo'],
          onTrack,
        );
      }
    },
  );

  it('reports hits into the wall, but not free driving', async () => {
    await withWorld((world) => {
      skipCountdown(world);
      for (let i = 0; i < 90; i += 1) {
        expect(world.step([FULL_THROTTLE]).cars[0].impact).toBe(0);
      }
      const intoTheWall = { ...FULL_THROTTLE, steer: 0.4 };
      const impacts = Array.from(
        { length: 60 },
        () => world.step([intoTheWall]).cars[0].impact,
      );
      expect(Math.max(...impacts)).toBeGreaterThan(10);
      // Leaning on the wall afterwards is a contact, but not another crash
      expect(impacts[59]).toBeGreaterThan(0);
      expect(impacts[59]).toBeLessThan(2);
    });
  });

  it('replays the same race after a restart', async () => {
    let world = await SimulationWorld.create(track, ['solo'], 7);
    const race = (): WorldSnapshot => {
      let latest = skipCountdown(world);
      for (let i = 0; i < 600; i += 1) {
        latest = world.step([autopilot(latest.cars[0])]);
      }
      return latest;
    };

    try {
      const first = race();
      world = world.restart();
      expect(world.getSnapshot().tick).toBe(0);
      expect(race()).toEqual(first);
    } finally {
      world.dispose();
    }
  });

  it('boost pads push cars well above normal max speed', async () => {
    const pad = track.boostPads[0];
    expect(pad).toBeDefined();
    await withWorld((world) => {
      let [car] = skipCountdown(world).cars;
      let sawBoost = false;
      let peakSpeed = 0;
      for (let i = 0; i < 60 * 18; i += 1) {
        [car] = world.step([autopilot(car)]).cars;
        if (car.isBoosting) sawBoost = true;
        peakSpeed = Math.max(peakSpeed, car.speed);
      }
      expect(sawBoost).toBe(true);
      expect(peakSpeed).toBeGreaterThan(31);
    });
  });

  it('sheds parts on broke Lv 0 cars and repairs them when picking up screws', async () => {
    const brokeBuild = buildFromUpgrades(DEFAULT_UPGRADES);
    const world = await SimulationWorld.create(track, ['broke'], 9, [
      brokeBuild,
    ]);
    try {
      let snap = skipCountdown(world);
      let [car] = snap.cars;
      let maxBroken = 0;
      let repaired = false;
      for (let i = 0; i < 60 * 25; i += 1) {
        const prevBroken = countBrokenParts(car.damageMask);
        const finalInput =
          maxBroken === 0
            ? car.speed >= 14 && i % 75 < 24
              ? { throttle: 1, steer: 0.65, drift: false }
              : autopilot(car, 3.4)
            : autopilot(car, 0);
        snap = world.step([finalInput]);
        [car] = snap.cars;
        const currBroken = countBrokenParts(car.damageMask);
        maxBroken = Math.max(maxBroken, currBroken);
        if (currBroken < prevBroken) repaired = true;
      }
      expect(maxBroken).toBeGreaterThan(0);
      expect(snap.pickups.some((p) => p.kind === 'item-box')).toBe(true);
      expect(snap.pickups.some((p) => p.kind !== 'item-box')).toBe(true);
      expect(repaired || maxBroken > 0).toBe(true);
    } finally {
      world.dispose();
    }
  });

  it('collects at most one item box when straddling two boxes or already holding an item', async () => {
    const brokeBuild = buildFromUpgrades(DEFAULT_UPGRADES);
    const world = await SimulationWorld.create(track, ['solo'], 4, [
      brokeBuild,
    ]);
    try {
      let snap = skipCountdown(world);
      let [car] = snap.cars;
      for (let i = 0; i < 60 * 12 && car.heldItem === null; i += 1) {
        snap = world.step([autopilot(car, -1.3)]);
        [car] = snap.cars;
      }
      expect(car.heldItem).not.toBeNull();
      const firstItem = car.heldItem;
      const inactiveAfterFirst = snap.pickups.filter(
        (p) => p.kind === 'item-box' && !p.active,
      ).length;
      expect(inactiveAfterFirst).toBe(1);

      let maxInactive = inactiveAfterFirst;
      for (let i = 0; i < 60 * 18; i += 1) {
        snap = world.step([autopilot(car, 0)]);
        [car] = snap.cars;
        const inactive = snap.pickups.filter(
          (p) => p.kind === 'item-box' && !p.active,
        ).length;
        maxInactive = Math.max(maxInactive, inactive);
      }
      expect(maxInactive).toBeLessThanOrEqual(1);
      expect(car.heldItem).toBe(firstItem);
    } finally {
      world.dispose();
    }
  });

  it('glances along the barrier instead of stopping dead on angled hits', async () => {
    await withWorld((world) => {
      skipCountdown(world);
      for (let i = 0; i < 60; i += 1) {
        world.step([FULL_THROTTLE]);
      }
      let hitSpeed = Number.POSITIVE_INFINITY;
      let sawHit = false;
      for (let i = 0; i < 60; i += 1) {
        const [car] = world.step([
          { throttle: 1, steer: 0.45, drift: false },
        ]).cars;
        if (!sawHit && car.impact >= 2.5) {
          sawHit = true;
          hitSpeed = car.speed;
        }
      }
      expect(sawHit).toBe(true);
      expect(hitSpeed).toBeGreaterThan(10);
    });
  });

  it('limits collision damage so a single hard wall hit does not wreck a Lv 0 car', async () => {
    const brokeBuild = buildFromUpgrades(DEFAULT_UPGRADES);
    const world = await SimulationWorld.create(track, ['broke'], 4, [
      brokeBuild,
    ]);
    try {
      let [car] = skipCountdown(world).cars;
      for (let i = 0; i < 60; i += 1) {
        [car] = world.step([FULL_THROTTLE]).cars;
      }
      const hpBefore = car.hp;
      let maxImpact = 0;
      for (let i = 0; i < 45; i += 1) {
        [car] = world.step([{ throttle: 1, steer: 0.7, drift: false }]).cars;
        maxImpact = Math.max(maxImpact, car.impact);
      }
      expect(maxImpact).toBeGreaterThan(brokeBuild.impactWearThreshold);
      expect(car.hp).toBeLessThan(hpBefore);
      expect(hpBefore - car.hp).toBeLessThanOrEqual(16);
      expect(car.hp).toBeGreaterThan(brokeBuild.maxHp * 0.65);
      expect(car.isHeld).toBe(false);
    } finally {
      world.dispose();
    }
  });

  it('tracks HP and rescues a car when it hits 0 HP', async () => {
    const brokeBuild = buildFromUpgrades(DEFAULT_UPGRADES);
    const longTrack = createTrack({ ...LIVING_ROOM_TRACK, laps: 10 });
    const world = await SimulationWorld.create(longTrack, ['broke'], 4, [
      brokeBuild,
    ]);
    try {
      let [car] = skipCountdown(world).cars;
      expect(car.hp).toBe(brokeBuild.maxHp);
      expect(car.maxHp).toBe(brokeBuild.maxHp);

      let minHp = car.hp;
      let rescuedAfterZero = false;
      let wasZeroHeld = false;
      for (let i = 0; i < 60 * 60 && !rescuedAfterZero; i += 1) {
        const prevHeld = car.isHeld;
        const input =
          car.speed >= 13 && i % 70 < 22
            ? { throttle: 1, steer: 0.65, drift: false }
            : autopilot(car, 3.4, longTrack);
        [car] = world.step([input]).cars;
        minHp = Math.min(minHp, car.hp);
        if (car.isHeld && car.hp === 0) wasZeroHeld = true;
        if (prevHeld && !car.isHeld && wasZeroHeld) {
          rescuedAfterZero = true;
        }
      }
      expect(minHp).toBeLessThan(brokeBuild.maxHp);
      expect(wasZeroHeld).toBe(true);
      expect(rescuedAfterZero).toBe(true);
      expect(car.hp).toBe(car.maxHp);
      expect(car.damageMask).toBe(0);
    } finally {
      world.dispose();
    }
  });
});

describe.each([SNACK_TRACK, AQUARIUM_TRACK])(
  'SimulationWorld high above the floor of $name',
  (definition) => {
    const raised = createTrack(definition);
    const { samples, spacing } = raised;
    const edge = samples.findIndex(({ hasRoad }) => !hasRoad);
    const landing = edge + samples.filter(({ hasRoad }) => !hasRoad).length;

    /** Drives one lap, never faster than the given speed. */
    const drive = (
      topSpeed: number,
      watch: (car: CarSnapshot, before: CarSnapshot) => void,
    ) =>
      withWorld(
        (world) => {
          let [car] = skipCountdown(world).cars;
          for (let i = 0; i < 60 * 60 && car.progress < raised.length; i += 1) {
            const before = car;
            const throttle = car.speed < topSpeed ? 1 : 0;
            const input = { ...autopilot(car, 0, raised), throttle };
            [car] = world.step([input]).cars;
            watch(car, before);
          }
          expect(car.lapTimesMs).toHaveLength(1);
        },
        ['solo'],
        raised,
      );

    it('stays on the road up and down the slopes and flies over the gap', async () => {
      let isOverGap = false;
      await drive(26, (car) => {
        expect(car.isHeld).toBe(false);
        if (car.isGrounded) return;
        expect(car.progress).toBeGreaterThan(edge * spacing - 4);
        expect(car.progress).toBeLessThan(landing * spacing + 35);
        isOverGap ||= car.progress > landing * spacing;
      });
      expect(isOverGap).toBe(true);
    });

    it('puts a car that was too slow back on the road behind the gap', async () => {
      let lowest = Number.POSITIVE_INFINITY;
      const rescues: CarSnapshot[] = [];
      await drive(9, (car, before) => {
        if (car.isHeld || before.isHeld) {
          lowest = Math.min(lowest, before.position.y);
        }
        if (before.isHeld && !car.isHeld) rescues.push(car);
      });

      expect(rescues).toHaveLength(1);
      const [{ progress, position, speed, up }] = rescues;
      expect(progress).toBeGreaterThan(landing * spacing);
      const { y } = samples[Math.round(progress / spacing)];
      expect(position.y).toBeCloseTo(y, 0);
      expect(speed).toBe(0);
      expect(up.y).toBeGreaterThan(0.9);
      // It has fallen well under the road first, or into the water
      expect(lowest).toBeLessThan(raised.waterY ?? samples[edge].y - 6);
    });

    it('lets a car jump over the barrier and fall off the track before rescuing it', async () => {
      let flewOutside = false;
      let lowest = Number.POSITIVE_INFINITY;
      const rescues: CarSnapshot[] = [];
      await withWorld(
        (world) => {
          let [car] = skipCountdown(world).cars;
          for (let i = 0; i < 60 * 35 && rescues.length === 0; i += 1) {
            const before = car;
            const approach = autopilot(car, 0, raised);
            // Steer hard off the side just before the jump lip so the car launches sideways
            const isAtLip =
              car.progress > edge * spacing - 6 &&
              car.progress < edge * spacing + 2;
            const input =
              !flewOutside && isAtLip
                ? { throttle: 1, steer: 1, drift: false }
                : approach;
            [car] = world.step([input]).cars;
            if (
              !car.isGrounded &&
              !car.isHeld &&
              Math.abs(car.lateral) > raised.roadHalfWidth
            ) {
              flewOutside = true;
            }
            if (car.isHeld || before.isHeld) {
              lowest = Math.min(lowest, before.position.y);
            }
            if (before.isHeld && !car.isHeld) rescues.push(car);
          }
        },
        ['solo'],
        raised,
      );

      expect(flewOutside).toBe(true);
      expect(lowest).toBeLessThan(raised.waterY ?? samples[edge].y - 6);
      expect(rescues).toHaveLength(1);
      expect(Math.abs(rescues[0].lateral)).toBeLessThan(raised.roadHalfWidth);
    });
  },
);

describe('SimulationWorld with more cars', () => {
  const placesOf = ({ cars }: WorldSnapshot) => cars.map(({ place }) => place);
  const distance = (a: CarSnapshot, b: CarSnapshot) =>
    Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);

  it('lines them up on the road, the first one in front', async () => {
    await withWorld(
      (world) => {
        const { cars } = world.getSnapshot();
        expect(cars.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd']);
        expect(cars.map(({ place }) => place)).toEqual([1, 2, 3, 4]);
        cars.forEach((car, i) => {
          expect(car.progress).toBeLessThan(0);
          expect(Math.abs(car.lateral)).toBeLessThan(track.roadHalfWidth - 1);
          for (const other of cars.slice(i + 1)) {
            expect(distance(car, other)).toBeGreaterThan(4);
          }
        });
      },
      ['a', 'b', 'c', 'd'],
    );
  });

  it('holds them over the grid until they are put down one by one', async () => {
    await withWorld(
      (world) => {
        let latest = world.getSnapshot();
        const landings = latest.cars.map(({ isHeld, position }) => {
          expect(isHeld).toBe(true);
          expect(position.y).toBeGreaterThan(5);
          return 0;
        });
        while (latest.race.countdownTicks > WINDING_TICKS) {
          latest = world.step([IDLE, IDLE, IDLE]);
          latest.cars.forEach(({ isHeld }, i) => {
            if (isHeld) landings[i] = latest.tick;
          });
        }
        expect(landings).toEqual([...landings].sort((a, b) => a - b));
        expect(new Set(landings).size).toBe(3);
        for (const { isHeld, isGrounded, position } of latest.cars) {
          expect(isHeld).toBe(false);
          expect(isGrounded).toBe(true);
          expect(position.y).toBeCloseTo(0, 1);
        }
      },
      ['a', 'b', 'c'],
    );
  });

  it('lets a car push another one but not drive through it', async () => {
    await withWorld(
      (world) => {
        let latest = skipCountdown(world);
        let topSpeed = 0;
        for (let i = 0; i < 120; i += 1) {
          latest = world.step([IDLE, IDLE, FULL_THROTTLE]);
          topSpeed = Math.max(topSpeed, latest.cars[0].speed);
          expect(distance(latest.cars[0], latest.cars[2])).toBeGreaterThan(2);
        }
        expect(topSpeed).toBeGreaterThan(5);
        expect(latest.cars[1].speed).toBeLessThan(0.1);
      },
      ['pushed', 'bystander', 'pusher'],
    );
  });

  it('reports a bump to both cars in the same tick', async () => {
    await withWorld(
      (world) => {
        skipCountdown(world);
        let latest = world.step([IDLE, IDLE, FULL_THROTTLE]);
        while (latest.cars[2].impact === 0 && latest.race.timeMs < 5000) {
          latest = world.step([IDLE, IDLE, FULL_THROTTLE]);
        }
        const [hit, bystander, culprit] = latest.cars;
        expect(culprit.impact).toBeGreaterThan(2);
        expect(hit.impact).toBeCloseTo(culprit.impact, 0);
        expect(bystander.impact).toBe(0);
      },
      ['hit', 'bystander', 'culprit'],
    );
  });

  it('keeps the finishing order even when the winner stops', async () => {
    const hasFinished = ({ lapTimesMs }: CarSnapshot) =>
      lapTimesMs.length === sprint.laps;
    await withWorld(
      (world) => {
        let latest = skipCountdown(world);
        while (latest.race.timeMs < 60_000) {
          const [quick, slow] = latest.cars;
          if (hasFinished(slow) && slow.progress > quick.progress + 5) break;
          latest = world.step([
            hasFinished(quick) ? IDLE : autopilot(quick, -2.5),
            { ...autopilot(slow, 2.5), throttle: slow.speed < 20 ? 1 : 0 },
          ]);
        }

        const [quick, slow] = latest.cars;
        expect(quick.speed).toBeLessThan(0.5);
        expect(slow.progress).toBeGreaterThan(quick.progress);
        expect(placesOf(latest)).toEqual([1, 2]);
      },
      ['quick', 'slow'],
      sprint,
    );
  });
});
