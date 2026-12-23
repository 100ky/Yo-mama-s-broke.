import * as THREE from 'three';
import type { SceneryBatch } from '../SceneryBatch';

const BRASS = new THREE.Color(0xdcbc62);

export function ball(
  radiusX: number,
  radiusY: number,
  radiusZ: number,
  segments = 12,
): THREE.BufferGeometry {
  return new THREE.SphereGeometry(
    1,
    segments,
    Math.round(segments * 0.7),
  ).scale(radiusX, radiusY, radiusZ);
}

/** Round bar lying across the toy, such as an axle or a wheel. */
export function crossBar(
  radius: number,
  length: number,
  segments = 14,
): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).rotateZ(
    Math.PI / 2,
  );
}

/** Round bar pointing forwards, such as a lamp or a boiler. */
export function longBar(
  radius: number,
  length: number,
  segments = 14,
): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).rotateX(
    Math.PI / 2,
  );
}

/** Butterfly key for the spring, sticking out backwards and turning around Z. */
export function addWindUpKey(batch: SceneryBatch): void {
  batch.addGeometry(longBar(0.06, 0.5, 8).translate(0, 0, 0.2), BRASS);
  batch.addBox([-0.14, 0.14], [-0.09, 0.09], [0.38, 0.48], BRASS);
  for (const x of [-0.32, 0.32]) {
    batch.addGeometry(
      new THREE.TorusGeometry(0.2, 0.075, 5, 12)
        .scale(1, 1, 0.7)
        .translate(x, 0, 0.43),
      BRASS,
    );
  }
}
