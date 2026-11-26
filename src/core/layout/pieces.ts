import { connectedComponents } from "../fragments";
import { chargeOf, getAtom, type AtomId, type Molecule } from "../molecule";
import { centroid, type Layout } from "./layout";
import {
  add,
  anyPerpendicular,
  cross,
  distance,
  dot,
  length,
  normalize,
  scale,
  sub,
  vec3,
  type Vec3,
} from "./vec";

/** How far a counter-ion sits from the atom it pairs with, in ångströms */
export const ION_DISTANCE = 2.8;

/** Gap between a piece with no partner and the rest, in ångströms */
const PIECE_GAP = 2.5;

/** Directions tried around a partner atom, spread evenly over a sphere */
const DIRECTIONS: readonly Vec3[] = (() => {
  const count = 96;
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - ((i + 0.5) / count) * 2;
    const r = Math.sqrt(1 - y * y);
    return vec3(Math.cos(golden * i) * r, y, Math.sin(golden * i) * r);
  });
})();

/**
 * Places the molecule's separate pieces (the ions of a salt) relative to
 * each other, each kept rigid. The largest piece stays where it is. A
 * charged piece goes next to an oppositely charged atom already placed
 * (about `ION_DISTANCE` away, on the side with the most room); anything
 * else goes beside what's been placed. A single piece is returned as is.
 */
export function arrangePieces(molecule: Molecule, layout: Layout): Layout {
  const pieces = connectedComponents(molecule).sort(
    (a, b) => b.length - a.length || a[0]! - b[0]!,
  );
  if (pieces.length < 2) {
    return layout;
  }

  const charge = (id: AtomId) => chargeOf(getAtom(molecule, id));
  const placed: Layout = new Map();
  // How many counter-ions each atom has, so they share them out
  const partners = new Map<AtomId, number>();

  for (const [index, piece] of pieces.entries()) {
    const own = new Map(piece.map((id) => [id, layout.get(id)!] as const));
    if (index === 0) {
      for (const [id, p] of own) {
        placed.set(id, p);
      }
      continue;
    }

    const net = piece.reduce((sum, id) => sum + charge(id), 0);
    const sign = Math.sign(net);
    // The piece's own charged atom faces its partner
    const anchor = piece.find((id) => Math.sign(charge(id)) === sign);
    const partner =
      sign === 0
        ? undefined
        : [...placed.keys()]
            .filter((id) => Math.sign(charge(id)) === -sign)
            .sort(
              (a, b) =>
                (partners.get(a) ?? 0) - (partners.get(b) ?? 0) || a - b,
            )[0];

    const moved =
      partner !== undefined && anchor !== undefined
        ? nextTo(own, anchor, partner, placed)
        : beside(own, placed);
    if (partner !== undefined && anchor !== undefined) {
      partners.set(partner, (partners.get(partner) ?? 0) + 1);
    }
    for (const [id, p] of moved) {
      placed.set(id, p);
    }
  }
  return placed;
}

/**
 * The piece moved (and turned) so `anchor` is `ION_DISTANCE` from `target`
 * with the rest of the piece pointing away, in the direction that keeps it
 * clearest of what's already placed.
 */
function nextTo(
  piece: Layout,
  anchor: AtomId,
  partner: AtomId,
  placed: Layout,
): Layout {
  const target = placed.get(partner)!;
  const centre = centroid(piece.values());
  const from = piece.get(anchor)!;
  const outward = sub(centre, from);

  let best: Layout = piece;
  let bestClearance = -Infinity;
  for (const direction of DIRECTIONS) {
    const turned =
      length(outward) < 1e-6 ? piece : turn(piece, from, outward, direction);
    const shift = sub(add(target, scale(direction, ION_DISTANCE)), from);
    const candidate = new Map(
      [...turned].map(([id, p]) => [id, add(p, shift)] as const),
    );
    // The anchor–partner distance is fixed; room is judged on the rest
    const clearance = minimumGap(candidate, placed, [anchor, partner]);
    if (clearance > bestClearance + 1e-9) {
      best = candidate;
      bestClearance = clearance;
    }
  }
  return best;
}

/** Rotates the piece about `pivot` so `from` points along `to` */
function turn(piece: Layout, pivot: Vec3, from: Vec3, to: Vec3): Layout {
  const u = normalize(from);
  const v = normalize(to);
  const cos = dot(u, v);
  if (cos > 1 - 1e-9) {
    return piece;
  }
  const axis = cos < -1 + 1e-9 ? anyPerpendicular(u) : normalize(cross(u, v));
  const angle = Math.acos(Math.max(-1, Math.min(1, cos)));
  return new Map(
    [...piece].map(
      ([id, p]) =>
        [id, add(pivot, rotate(sub(p, pivot), axis, angle))] as const,
    ),
  );
}

/** Rodrigues' rotation of `v` about a unit `axis` */
function rotate(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return add(
    add(scale(v, cos), scale(cross(axis, v), sin)),
    scale(axis, dot(axis, v) * (1 - cos)),
  );
}

/** Closest distance between an atom of `a` and one of `b`, but `skip` */
function minimumGap(
  a: Layout,
  b: Layout,
  [skipA, skipB]: [AtomId, AtomId],
): number {
  let gap = Infinity;
  for (const [i, p] of a) {
    for (const [j, q] of b) {
      if (i !== skipA || j !== skipB) {
        gap = Math.min(gap, distance(p, q));
      }
    }
  }
  return gap;
}

/** The piece to the right of everything placed, level with its middle */
function beside(piece: Layout, placed: Layout): Layout {
  const bounds = (layout: Layout) => {
    const points = [...layout.values()];
    const range = (axis: "x" | "y" | "z") => [
      Math.min(...points.map((p) => p[axis])),
      Math.max(...points.map((p) => p[axis])),
    ];
    return { x: range("x"), y: range("y"), z: range("z") };
  };
  const a = bounds(placed);
  const b = bounds(piece);
  const middle = (r: number[]) => (r[0]! + r[1]!) / 2;
  const shift = vec3(
    a.x[1]! - b.x[0]! + PIECE_GAP,
    middle(a.y) - middle(b.y),
    middle(a.z) - middle(b.z),
  );
  return new Map([...piece].map(([id, p]) => [id, add(p, shift)] as const));
}
