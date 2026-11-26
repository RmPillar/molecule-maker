import { ELEMENTS, type ElementSymbol } from "../elements";
import { connectedComponents } from "../fragments";
import { getAtom, neighbours, type AtomId, type Molecule } from "../molecule";
import { centred, type Layout } from "./layout";
import { arrangePieces } from "./pieces";
import { applyStereo } from "./stereo";

export type { Layout };
import {
  add,
  cross,
  distance,
  dot,
  negate,
  normalize,
  scale,
  sub,
  vec3,
  X,
  Z,
  ZERO,
  type Vec3,
} from "./vec";

/** Non-bonded atoms closer than this (Å) count as colliding */
export const MIN_CLEARANCE = 1.0;

// Directions closer than 60° to an existing bond are treated as taken
const TOO_CLOSE = Math.cos(Math.PI / 3);

// Ring substituents on atoms with two of them splay out of the ring plane
const RING_TILT = (50 * Math.PI) / 180;

// Gap between disconnected pieces (e.g. a loaded file with two molecules)
const COMPONENT_GAP = 3;

export function bondLength(a: ElementSymbol, b: ElementSymbol): number {
  return ELEMENTS[a].covalentRadius + ELEMENTS[b].covalentRadius;
}

/**
 * Textbook-style layout: the longest chain runs straight along X, branches
 * leave at right angles (in the XY plane first, then ±Z), rings are regular
 * polygons, and hydrogens fill the remaining right-angle directions, much
 * like a displayed formula. Separate pieces (ions) are each laid out, then
 * placed next to their counter-ions. Positions are centred on the origin.
 */
export function layoutSimple(molecule: Molecule): Layout {
  const layout: Layout = new Map();
  let nextMinY = 0;

  for (const component of connectedComponents(molecule)) {
    const part = layoutComponent(molecule, component);
    const ys = [...part.values()].map((p) => p.y);
    const shift = vec3(0, nextMinY - Math.min(...ys), 0);

    for (const [id, position] of part) {
      layout.set(id, add(position, shift));
    }
    nextMinY += Math.max(...ys) - Math.min(...ys) + COMPONENT_GAP;
  }

  // Then show any chosen stereochemistry, and bring ions together
  return centred(arrangePieces(molecule, applyStereo(molecule, layout)));
}

function layoutComponent(molecule: Molecule, ids: AtomId[]): Layout {
  const element = (id: AtomId) => getAtom(molecule, id).element;
  const length = (a: AtomId, b: AtomId) => bondLength(element(a), element(b));

  // The skeleton is every non-hydrogen atom; it's placed before hydrogens so
  // chains and branches get the best directions
  let skeleton = ids.filter((id) => element(id) !== "H");
  if (skeleton.length === 0) {
    skeleton = [ids[0]!];
  }
  const inSkeleton = new Set(skeleton);
  const skeletonNeighbours = (id: AtomId) =>
    neighbours(molecule, id).filter((n) => inSkeleton.has(n));

  const tree = spanningTree(skeleton, skeletonNeighbours);
  const rings = findRings(tree, skeletonNeighbours);
  const ringsOf = new Map<AtomId, AtomId[][]>();
  for (const ring of rings) {
    for (const id of ring) {
      ringsOf.set(id, [...(ringsOf.get(id) ?? []), ring]);
    }
  }

  const positions: Layout = new Map();
  const incoming = new Map<AtomId, Vec3>(); // direction travelled to reach each atom
  const usedDirections = new Map<AtomId, Vec3[]>();
  const ringSlots = new Map<AtomId, Vec3[]>();
  const placedRings = new Set<AtomId[]>();

  const used = (id: AtomId) => {
    let list = usedDirections.get(id);
    if (!list) {
      usedDirections.set(id, (list = []));
    }
    return list;
  };

  function clearance(point: Vec3, ignore: AtomId): number {
    let min = Infinity;
    for (const [id, position] of positions) {
      if (id !== ignore) {
        min = Math.min(min, distance(point, position));
      }
    }
    return min;
  }

  function candidateDirections(id: AtomId): Vec3[] {
    const forward = incoming.get(id)!;
    const normal = Math.abs(forward.z) > 0.9 ? X : Z;
    const side = normalize(cross(normal, forward));
    const axes = [forward, side, negate(side), normal, negate(normal)];
    // The root has no parent behind it, so "backwards" is free too
    const isRoot = id === tree.root;
    const generic = isRoot
      ? [forward, negate(forward), side, negate(side), normal, negate(normal)]
      : [...axes, negate(forward)];

    return [...(ringSlots.get(id) ?? []), ...generic];
  }

  function chooseDirection(parent: AtomId, child: AtomId): Vec3 {
    const from = positions.get(parent)!;
    const bond = length(parent, child);
    const lookAhead = (tree.height.get(child) ?? 0) > 0;
    const taken = used(parent);

    let best: Vec3 | null = null;
    let bestClearance = -Infinity;

    for (const direction of candidateDirections(parent)) {
      if (taken.some((t) => dot(t, direction) > TOO_CLOSE)) {
        continue;
      }
      const point = add(from, scale(direction, bond));
      let room = clearance(point, parent);
      if (lookAhead) {
        room = Math.min(
          room,
          clearance(add(point, scale(direction, bond)), parent),
        );
      }
      if (room >= MIN_CLEARANCE) {
        return direction;
      }
      if (room > bestClearance) {
        best = direction;
        bestClearance = room;
      }
    }

    // Every direction is taken (shouldn't happen within valence limits)
    return best ?? candidateDirections(parent)[0]!;
  }

  function place(id: AtomId, position: Vec3, direction: Vec3, parent?: AtomId) {
    positions.set(id, position);
    incoming.set(id, direction);
    if (parent !== undefined) {
      used(id).push(negate(direction));
      used(parent).push(direction);
    }
  }

  /**
   * Places a ring, and any rings fused to it (sharing a bond), as regular
   * polygons in one plane, then the atoms hanging off them.
   */
  function placeRingSystem(first: AtomId[], entry: AtomId) {
    placedRings.add(first);

    const start = first.indexOf(entry);
    const ordered = [...first.slice(start), ...first.slice(0, start)];
    const count = ordered.length;
    const radius = sideOf(ordered) / (2 * Math.sin(Math.PI / count));

    // The first ring grows forward from the entry atom, in the current plane
    const forward = incoming.get(entry)!;
    const normal = Math.abs(forward.z) > 0.9 ? X : Z;
    const across = normalize(cross(normal, forward));
    // The plane the polygons are drawn in (forward may tilt out of `normal`'s)
    const plane = normalize(cross(forward, across));
    const centres = new Map<AtomId[], Vec3>([
      [first, add(positions.get(entry)!, scale(forward, radius))],
    ]);

    ordered.forEach((id, i) => {
      if (i > 0) {
        const angle = Math.PI + (2 * Math.PI * i) / count;
        const radial = add(
          scale(forward, Math.cos(angle)),
          scale(across, Math.sin(angle)),
        );
        positions.set(id, add(centres.get(first)!, scale(radial, radius)));
      }
    });

    // Fused rings: each shares a bond with one already placed, and is drawn
    // on the far side of that bond
    for (let fused = nextFused(); fused; fused = nextFused()) {
      const { ring, shared } = fused;
      placedRings.add(ring);
      centres.set(ring, placeFused(ring, shared, centres, plane));
    }

    const system = [...centres.keys()];
    const members = [...new Set(system.flat())];
    for (const id of members) {
      const here = positions.get(id)!;
      // Pointing out of the system: away from the centre of every ring it's in
      const radial = normalize(
        system
          .filter((ring) => ring.includes(id))
          .reduce(
            (sum, ring) => add(sum, normalize(sub(here, centres.get(ring)!))),
            ZERO,
          ),
      );
      incoming.set(id, radial);
      for (const ring of system.filter((r) => r.includes(id))) {
        const k = ring.indexOf(id);
        for (const other of [
          ring[(k + 1) % ring.length]!,
          ring[(k + ring.length - 1) % ring.length]!,
        ]) {
          const direction = normalize(sub(positions.get(other)!, here));
          if (!used(id).some((d) => dot(d, direction) > 0.999)) {
            used(id).push(direction);
          }
        }
      }

      // Substituents point outwards; two of them splay above and below the
      // ring's own plane (unit length only if tilted about its true normal)
      const unplaced = neighbours(molecule, id).filter(
        (n) => !positions.has(n),
      );
      const tilted = (sign: number) =>
        add(
          scale(radial, Math.cos(RING_TILT)),
          scale(plane, sign * Math.sin(RING_TILT)),
        );
      ringSlots.set(
        id,
        unplaced.length >= 2 ? [tilted(1), tilted(-1)] : [radial],
      );
    }

    for (const id of members) {
      placeChildren(id, true);
    }
  }

  /** A ring sharing exactly one bond with placed rings, with the rest free */
  function nextFused(): { ring: AtomId[]; shared: [AtomId, AtomId] } | null {
    for (const ring of rings) {
      if (placedRings.has(ring)) {
        continue;
      }
      const placed = ring.filter((id) => positions.has(id));
      if (placed.length !== 2) {
        continue;
      }
      const [a, b] = placed as [AtomId, AtomId];
      const gap = Math.abs(ring.indexOf(a) - ring.indexOf(b));
      if (gap === 1 || gap === ring.length - 1) {
        return { ring, shared: [a, b] };
      }
    }
    return null;
  }

  /** Positions a fused ring's free atoms; returns its centre */
  function placeFused(
    ring: AtomId[],
    [a, b]: [AtomId, AtomId],
    centres: Map<AtomId[], Vec3>,
    normal: Vec3,
  ): Vec3 {
    const count = ring.length;
    const pa = positions.get(a)!;
    const pb = positions.get(b)!;
    const middle = scale(add(pa, pb), 0.5);
    // Away from the ring the shared bond already belongs to
    const neighbourRing = [...centres.keys()].find(
      (r) => r.includes(a) && r.includes(b),
    )!;
    const outward = normalize(sub(middle, centres.get(neighbourRing)!));
    // Sized to the shared bond so the two rings meet exactly
    const apothem = distance(pa, pb) / (2 * Math.tan(Math.PI / count));
    const centre = add(middle, scale(outward, apothem));

    // Walk the ring from b, away from a, rotating about the centre
    const ib = ring.indexOf(b);
    const step = ring[(ib + 1) % count] === a ? -1 : 1;
    const fromB = sub(pb, centre);
    const angle = (2 * Math.PI) / count;
    // Walking away from a means rotating opposite to the way that reaches a
    const reachesA = (direction: number) =>
      distance(add(centre, rotate(fromB, normal, direction * angle)), pa);
    const sign = reachesA(-1) < reachesA(1) ? 1 : -1;

    for (let k = 1; k < count - 1; k++) {
      const id = ring[(ib + step * k + count) % count]!;
      positions.set(id, add(centre, rotate(fromB, normal, sign * angle * k)));
    }
    return centre;
  }

  /** Average bond length around a ring */
  function sideOf(ring: AtomId[]): number {
    return (
      ring.reduce(
        (sum, id, i) => sum + length(id, ring[(i + 1) % ring.length]!),
        0,
      ) / ring.length
    );
  }

  function placeChildren(id: AtomId, skeletonOnly: boolean) {
    const children = neighbours(molecule, id)
      .filter((n) => !positions.has(n) && (!skeletonOnly || inSkeleton.has(n)))
      // The child leading the longest chain goes first, so it continues straight
      .sort((a, b) => (tree.height.get(b) ?? -1) - (tree.height.get(a) ?? -1));

    for (const child of children) {
      if (positions.has(child)) {
        continue; // placed as part of a ring reached through an earlier child
      }
      const direction = chooseDirection(id, child);
      place(
        child,
        add(positions.get(id)!, scale(direction, length(id, child))),
        direction,
        id,
      );
      expand(child, skeletonOnly);
    }
  }

  function expand(id: AtomId, skeletonOnly: boolean) {
    // A ring entered here, with none of its other atoms placed yet
    const ring = ringsOf
      .get(id)
      ?.find(
        (r) =>
          !placedRings.has(r) &&
          r.every((other) => other === id || !positions.has(other)),
      );
    if (ring) {
      placeRingSystem(ring, id);
    } else {
      placeChildren(id, skeletonOnly);
    }
  }

  place(tree.root, ZERO, X);
  expand(tree.root, true);

  // Then hydrogens (and anything else left), in the order atoms were placed
  for (const id of [...positions.keys()]) {
    placeChildren(id, false);
  }

  return positions;
}

interface SpanningTree {
  root: AtomId;
  parent: Map<AtomId, AtomId>;
  /** Longest downward path (in bonds) from each atom */
  height: Map<AtomId, number>;
  order: AtomId[];
}

/**
 * BFS tree rooted at one end of the skeleton's longest path, so following
 * the tallest child from the root traces the main chain.
 */
function spanningTree(
  skeleton: AtomId[],
  neighboursOf: (id: AtomId) => AtomId[],
): SpanningTree {
  const bfs = (start: AtomId) => {
    const parent = new Map<AtomId, AtomId>();
    const order = [start];
    const seen = new Set([start]);
    for (let i = 0; i < order.length; i++) {
      for (const next of neighboursOf(order[i]!)) {
        if (!seen.has(next)) {
          seen.add(next);
          parent.set(next, order[i]!);
          order.push(next);
        }
      }
    }
    return { parent, order };
  };

  const root = bfs(skeleton[0]!).order.at(-1)!;
  const { parent, order } = bfs(root);

  const height = new Map<AtomId, number>();
  for (const id of [...order].reverse()) {
    const own = height.get(id) ?? 0;
    height.set(id, own);
    const up = parent.get(id);
    if (up !== undefined) {
      height.set(up, Math.max(height.get(up) ?? 0, own + 1));
    }
  }

  return { root, parent, height, order };
}

/**
 * The rings to draw: the smallest set of smallest rings. Fused rings
 * (naphthalene, indole, purines) come out as their small rings rather than
 * the outline around them.
 *
 * Candidates are the shortest cycle through each bond; they're taken
 * smallest first, skipping any that's just a combination of rings already
 * taken (checked with edge sets over GF(2)), until there are as many rings
 * as the skeleton has (bonds − atoms + 1).
 */
function findRings(
  tree: SpanningTree,
  neighboursOf: (id: AtomId) => AtomId[],
): AtomId[][] {
  const atoms = tree.order;
  const edgeIndex = new Map<string, number>();
  const edgeKey = (a: AtomId, b: AtomId) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  for (const a of atoms) {
    for (const b of neighboursOf(a)) {
      if (a < b) {
        edgeIndex.set(edgeKey(a, b), edgeIndex.size);
      }
    }
  }
  const ringCount = edgeIndex.size - atoms.length + 1;
  if (ringCount <= 0) {
    return [];
  }

  // Shortest path a → b without using the bond a–b itself
  const shortestPath = (a: AtomId, b: AtomId): AtomId[] | null => {
    const previous = new Map<AtomId, AtomId>([[a, a]]);
    const queue = [a];
    for (let i = 0; i < queue.length && !previous.has(b); i++) {
      const current = queue[i]!;
      for (const next of neighboursOf(current)) {
        if (current === a && next === b) {
          continue;
        }
        if (!previous.has(next)) {
          previous.set(next, current);
          queue.push(next);
        }
      }
    }
    if (!previous.has(b)) {
      return null;
    }
    const path = [b];
    for (let at = b; at !== a; at = previous.get(at)!) {
      path.push(previous.get(at)!);
    }
    return path.reverse();
  };

  const candidates = new Map<string, AtomId[]>();
  for (const key of edgeIndex.keys()) {
    const [a, b] = key.split("-").map(Number) as [AtomId, AtomId];
    const ring = shortestPath(a, b);
    if (ring) {
      candidates.set([...ring].sort((x, y) => x - y).join(","), ring);
    }
  }

  const edgesOf = (ring: AtomId[]) => {
    const bits = new Set<number>();
    ring.forEach((id, i) =>
      bits.add(edgeIndex.get(edgeKey(id, ring[(i + 1) % ring.length]!))!),
    );
    return bits;
  };
  // Row-reduced basis: pivot edge → edge set
  const basis = new Map<number, Set<number>>();
  const independent = (edges: Set<number>) => {
    let row = new Set(edges);
    for (;;) {
      const pivot = Math.max(...row);
      const existing = basis.get(pivot);
      if (!existing) {
        basis.set(pivot, row);
        return true;
      }
      const next = new Set(row);
      for (const edge of existing) {
        if (next.has(edge)) {
          next.delete(edge);
        } else {
          next.add(edge);
        }
      }
      if (next.size === 0) {
        return false;
      }
      row = next;
    }
  };

  const rings: AtomId[][] = [];
  for (const ring of [...candidates.values()].sort(
    (a, b) => a.length - b.length,
  )) {
    if (independent(edgesOf(ring))) {
      rings.push(ring);
      if (rings.length === ringCount) {
        break;
      }
    }
  }
  return rings;
}

/** Rotates `v` (perpendicular to `axis`) by `angle` about the unit `axis` */
function rotate(v: Vec3, axis: Vec3, angle: number): Vec3 {
  return add(scale(v, Math.cos(angle)), scale(cross(axis, v), Math.sin(angle)));
}
