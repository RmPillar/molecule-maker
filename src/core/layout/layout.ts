import type { AtomId } from "../molecule";
import { add, scale, sub, ZERO, type Vec3 } from "./vec";

/** Position of every atom, in ångströms */
export type Layout = Map<AtomId, Vec3>;

export function centroid(points: Iterable<Vec3>): Vec3 {
  let sum = ZERO;
  let count = 0;
  for (const point of points) {
    sum = add(sum, point);
    count++;
  }
  return count === 0 ? ZERO : scale(sum, 1 / count);
}

/** The same layout translated so its centroid is at the origin */
export function centred(layout: Layout): Layout {
  const centre = centroid(layout.values());
  return new Map([...layout].map(([id, p]) => [id, sub(p, centre)]));
}
