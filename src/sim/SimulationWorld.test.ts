import { describe, expect, it } from 'vitest';
import { createPrng } from './prng';
import { SimulationWorld } from './SimulationWorld';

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
  it('accelerates forward when throttle is held', async () => {
    const world = await SimulationWorld.create(123);
    try {
      const initial = world.getSnapshot().cars[0];
      expect(initial).toBeDefined();

      let latest = world.getSnapshot();
      for (let i = 0; i < 60; i += 1) {
        latest = world.step({ throttle: 1, steer: 0, drift: false });
      }

      const car = latest.cars[0];
      expect(car).toBeDefined();
      expect(latest.tick).toBe(60);
      expect(car.speed).toBeGreaterThan(5);
      expect(car.position.z).toBeLessThan(initial.position.z - 5);
    } finally {
      world.dispose();
    }
  });

  it('changes yaw when steering while moving', async () => {
    const world = await SimulationWorld.create(123);
    try {
      let latest = world.getSnapshot();
      for (let i = 0; i < 45; i += 1) {
        latest = world.step({ throttle: 1, steer: 1, drift: false });
      }

      const car = latest.cars[0];
      expect(car).toBeDefined();
      expect(car.yaw).toBeLessThan(-0.3);
    } finally {
      world.dispose();
    }
  });
});
