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

/** Strand sizes for a style of bond, in ångströms */
export interface BondSizes {
  readonly single: number;
  /** Radius of each strand of a double or triple bond */
  readonly multiple: number;
  /** Centre-to-centre gap between the strands of a double or triple bond */
  readonly spacing: number;
}

export const SINGLE_RADIUS = 0.1;
export const MULTIPLE_RADIUS = 0.065;
export const STRAND_SPACING = 0.22;

/** Ball-and-stick bonds */
export const BALL_BONDS: BondSizes = {
  single: SINGLE_RADIUS,
  multiple: MULTIPLE_RADIUS,
  spacing: STRAND_SPACING,
};

/** Thin lines, like a drawn skeletal formula */
export const STICK_BONDS: BondSizes = {
  single: 0.045,
  multiple: 0.045,
  spacing: 0.24,
};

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
  sizes: BondSizes = BALL_BONDS,
): Cylinder[] {
  if (order === 1) {
    return [{ start: a, end: b, radius: sizes.single }];
  }

  const axis = normalize(sub(b, a));
  const inPlane = planePoint ? rejection(sub(planePoint, a), axis) : undefined;
  const offsetDirection =
    inPlane && length(inPlane) > 1e-3
      ? normalize(inPlane)
      : anyPerpendicular(axis);

  const offsets =
    order === 2
      ? [-sizes.spacing / 2, sizes.spacing / 2]
      : [-sizes.spacing, 0, sizes.spacing];

  return offsets.map((offset) => {
    const shift = scale(offsetDirection, offset);
    return {
      start: add(a, shift),
      end: add(b, shift),
      radius: sizes.multiple,
    };
  });
}

/** How far a double bond's inner line stops short of each end, in ångströms */
const INNER_LINE_TRIM = 0.25;

/**
 * Lines for a bond in the stick style. Given an `inside` direction (towards
 * the rest of the molecule, e.g. into a ring), a double bond is drawn as a
 * skeletal formula draws it: a full line between the atoms, and a shorter
 * one beside it on that side. Otherwise the lines straddle the bond.
 */
export function stickCylinders(
  a: Vec3,
  b: Vec3,
  order: BondOrder,
  planePoint?: Vec3,
  inside?: Vec3,
): Cylinder[] {
  if (order !== 2 || !inside) {
    return bondCylinders(a, b, order, planePoint, STICK_BONDS);
  }
  const axis = normalize(sub(b, a));
  const trim = Math.min(INNER_LINE_TRIM, length(sub(b, a)) * 0.2);
  const shift = scale(normalize(inside), STICK_BONDS.spacing);
  return [
    { start: a, end: b, radius: STICK_BONDS.single },
    {
      start: add(add(a, shift), scale(axis, trim)),
      end: add(sub(b, scale(axis, trim)), shift),
      radius: STICK_BONDS.multiple,
    },
  ];
}
