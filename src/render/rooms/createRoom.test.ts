import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildMakeWayTrack } from '../../sim/makeWay';
import { createTrack, offsetFromCentre } from '../../sim/track';
import { TRACKS } from '../../sim/tracks';
import { createRoom } from './createRoom';

// Textures are painted on a canvas, which Node does not have
vi.mock('../textures', async (importOriginal) => {
  const { Texture } = await import('three');
  const names = Object.keys(await importOriginal<object>());
  return Object.fromEntries(names.map((name) => [name, () => new Texture()]));
});

/** Room for the tallest toy above the road [m]. */
const CLEARANCE = 3;

const MAKE_WAY_FULL = buildMakeWayTrack(
  [
    'turbo-straight',
    'chicane',
    'jump-ramp',
    'open-bridge',
    'camel-hills',
    'hairpin',
    'sky-bend',
    'turbo-straight',
  ],
  8,
);

describe.each([...TRACKS, MAKE_WAY_FULL])('room around $name', (definition) => {
  it('keeps the furniture off the road', () => {
    const track = createTrack(definition);
    const { samples, spacing, roadHalfWidth } = track;
    const room = createRoom(definition, track);
    const furniture = room.root
      .getObjectsByProperty('isMesh', true)
      // Fish and bubbles are somewhere else every time
      .filter((mesh) => !(mesh instanceof THREE.InstancedMesh));

    const caster = new THREE.Raycaster();
    const isFree = (from: THREE.Vector3, to: THREE.Vector3) => {
      const way = to.clone().sub(from);
      caster.far = way.length();
      caster.set(from, way.normalize());
      return caster.intersectObjects(furniture, false).length === 0;
    };
    const above = (index: number, side: number, height: number) => {
      const sample = samples[index % samples.length];
      const { x, y, z } = offsetFromCentre(sample, side * roadHalfWidth);
      return new THREE.Vector3(x, y + height, z);
    };

    const blockedAt = samples.flatMap(({ hasRoad }, i) => {
      if (!hasRoad) return [];
      const isDrivable = [-0.9, 0, 0.9].every(
        (side) =>
          isFree(above(i, side, CLEARANCE), above(i, side, 0)) &&
          isFree(above(i, side, 1), above(i + 1, side, 1)),
      );
      return isDrivable ? [] : [Math.round(i * spacing)];
    });
    expect(blockedAt, 'metres from the start line').toEqual([]);
    room.dispose();
  });
});
