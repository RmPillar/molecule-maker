import type { BondOrder } from "../core/molecule";
import {
  add,
  anyPerpendicular,
  length,
  normalize,
  rejection,
  scale,
  sub,
  type Vec3,
} from "../core/layout/vec";

export interface Cylinder {
  readonly start: Vec3;
  readonly end: Vec3;
  readonly radius: number;
}

export const SINGLE_RADIUS = 0.1;
export const MULTIPLE_RADIUS = 0.065;
/** Centre-to-centre gap between the strands of a double or triple bond */
export const STRAND_SPACING = 0.22;

/**
 * Cylinders for a bond between atom centres `a` and `b`. Double and triple
 * bonds are parallel strands offset within the plane containing `planePoint`
 * (usually a neighbouring atom) so they lie flat in the molecule.
 */
export function bondCylinders(
  a: Vec3,
  b: Vec3,
  order: BondOrder,
  planePoint?: Vec3,
): Cylinder[] {
  if (order === 1) {
    return [{ start: a, end: b, radius: SINGLE_RADIUS }];
  }

  const axis = normalize(sub(b, a));
  const inPlane = planePoint ? rejection(sub(planePoint, a), axis) : undefined;
  const offsetDirection =
    inPlane && length(inPlane) > 1e-3
      ? normalize(inPlane)
      : anyPerpendicular(axis);

  const offsets =
    order === 2
      ? [-STRAND_SPACING / 2, STRAND_SPACING / 2]
      : [-STRAND_SPACING, 0, STRAND_SPACING];

  return offsets.map((offset) => {
    const shift = scale(offsetDirection, offset);
    return {
      start: add(a, shift),
      end: add(b, shift),
      radius: MULTIPLE_RADIUS,
    };
  });
}
