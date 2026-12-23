import type { Vec3 } from './types';

export const UP: Readonly<Vec3> = { x: 0, y: 1, z: 0 };

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/** a + b * scale */
export function addScaled(a: Vec3, b: Vec3, scale: number): Vec3 {
  return {
    x: a.x + b.x * scale,
    y: a.y + b.y * scale,
    z: a.z + b.z * scale,
  };
}

export function normalize({ x, y, z }: Vec3): Vec3 {
  const length = Math.hypot(x, y, z);
  return { x: x / length, y: y / length, z: z / length };
}

/** Direction a car with this yaw faces on a surface with the given normal. */
export function getForward(yaw: number, normal: Vec3): Vec3 {
  const facing = { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) };
  return normalize(addScaled(facing, normal, -dot(facing, normal)));
}
