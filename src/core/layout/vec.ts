// Minimal 3D vector maths so layout code stays free of Three.js

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const vec3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

export const X: Vec3 = vec3(1, 0, 0);
export const Y: Vec3 = vec3(0, 1, 0);
export const Z: Vec3 = vec3(0, 0, 1);
export const ZERO: Vec3 = vec3(0, 0, 0);

export const add = (a: Vec3, b: Vec3) => vec3(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vec3, b: Vec3) => vec3(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Vec3, s: number) => vec3(a.x * s, a.y * s, a.z * s);
export const negate = (a: Vec3) => scale(a, -1);
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a: Vec3) => Math.sqrt(dot(a, a));
export const distance = (a: Vec3, b: Vec3) => length(sub(a, b));

export const cross = (a: Vec3, b: Vec3) =>
  vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

export function normalize(a: Vec3): Vec3 {
  const len = length(a);
  return len === 0 ? ZERO : scale(a, 1 / len);
}

/** Any unit vector perpendicular to `a` */
export function anyPerpendicular(a: Vec3): Vec3 {
  return normalize(cross(a, Math.abs(a.z) < 0.9 ? Z : X));
}

/** Component of `v` perpendicular to unit vector `axis` */
export function rejection(v: Vec3, axis: Vec3): Vec3 {
  return sub(v, scale(axis, dot(v, axis)));
}
