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

/** Gap between a molecule and one shown beside it, in ångströms */
const BESIDE_GAP = 2.5;

/**
 * Two layouts side by side: `extra` to the right of `base` along x, level
 * with it, and the pair centred on the origin. Used to preview a molecule
 * that's about to be attached.
 */
export function besideLayout(base: Layout, extra: Layout): Layout {
  const box = (layout: Layout) => {
    const points = [...layout.values()];
    const min = (axis: "x" | "y" | "z") =>
      Math.min(...points.map((p) => p[axis]));
    const max = (axis: "x" | "y" | "z") =>
      Math.max(...points.map((p) => p[axis]));
    return {
      minX: min("x"),
      maxX: max("x"),
      centre: {
        x: 0,
        y: (min("y") + max("y")) / 2,
        z: (min("z") + max("z")) / 2,
      },
    };
  };
  if (base.size === 0) {
    return centred(extra);
  }
  const a = box(base);
  const b = box(extra);
  const shift = {
    x: a.maxX - b.minX + BESIDE_GAP,
    y: a.centre.y - b.centre.y,
    z: a.centre.z - b.centre.z,
  };
  const combined: Layout = new Map(base);
  for (const [id, p] of extra) {
    combined.set(id, add(p, shift));
  }

  // Centre the pair's bounding box, not its centroid, so both stay in view
  const all = box(combined);
  const middle = {
    x: (all.minX + all.maxX) / 2,
    y: all.centre.y,
    z: all.centre.z,
  };
  return new Map([...combined].map(([id, p]) => [id, sub(p, middle)]));
}
