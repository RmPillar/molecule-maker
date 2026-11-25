import { ELEMENTS, type ElementSymbol } from "../elements";
import { connectedComponents } from "../fragments";
import { getAtom, neighbours, type AtomId, type Molecule } from "../molecule";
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

export type Layout = Map<AtomId, Vec3>;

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
 * like a displayed formula. Positions are centred on the origin.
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

  return centred(layout);
}

function centred(layout: Layout): Layout {
  if (layout.size === 0) {
    return layout;
  }
  let sum = ZERO;
  for (const position of layout.values()) {
    sum = add(sum, position);
  }
  const centre = scale(sum, 1 / layout.size);
  return new Map([...layout].map(([id, p]) => [id, sub(p, centre)]));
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

  function placeRing(ring: AtomId[], entry: AtomId) {
    placedRings.add(ring);

    const start = ring.indexOf(entry);
    const ordered = [...ring.slice(start), ...ring.slice(0, start)];
    const count = ordered.length;
    const side =
      ordered.reduce(
        (sum, id, i) => sum + length(id, ordered[(i + 1) % count]!),
        0,
      ) / count;
    const radius = side / (2 * Math.sin(Math.PI / count));

    // The ring grows forward from the entry atom, in the current drawing plane
    const forward = incoming.get(entry)!;
    const normal = Math.abs(forward.z) > 0.9 ? X : Z;
    const across = normalize(cross(normal, forward));
    const centre = add(positions.get(entry)!, scale(forward, radius));

    ordered.forEach((id, i) => {
      const angle = Math.PI + (2 * Math.PI * i) / count;
      const radial = add(
        scale(forward, Math.cos(angle)),
        scale(across, Math.sin(angle)),
      );
      if (i > 0) {
        positions.set(id, add(centre, scale(radial, radius)));
      }
      incoming.set(id, radial);
    });

    ordered.forEach((id, i) => {
      const here = positions.get(id)!;
      for (const other of [
        ordered[(i + 1) % count]!,
        ordered[(i + count - 1) % count]!,
      ]) {
        used(id).push(normalize(sub(positions.get(other)!, here)));
      }

      // Substituents point outwards; two of them splay above and below the ring
      const radial = incoming.get(id)!;
      const unplaced = neighbours(molecule, id).filter(
        (n) => !positions.has(n),
      );
      const tilted = (sign: number) =>
        add(
          scale(radial, Math.cos(RING_TILT)),
          scale(normal, sign * Math.sin(RING_TILT)),
        );
      ringSlots.set(
        id,
        unplaced.length >= 2 ? [tilted(1), tilted(-1)] : [radial],
      );
    });

    for (const id of ordered) {
      placeChildren(id, true);
    }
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
    const ring = rings.get(id);
    if (ring && !placedRings.has(ring)) {
      placeRing(ring, id);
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
 * Each bond missing from the spanning tree closes a ring. Rings sharing atoms
 * (fused systems) can't be built in the editor; any after the first are left
 * to the tree layout, which draws their closing bond stretched.
 */
function findRings(
  tree: SpanningTree,
  neighboursOf: (id: AtomId) => AtomId[],
): Map<AtomId, AtomId[]> {
  const rings = new Map<AtomId, AtomId[]>();

  const pathToRoot = (id: AtomId) => {
    const path = [id];
    for (
      let up = tree.parent.get(id);
      up !== undefined;
      up = tree.parent.get(up)
    ) {
      path.push(up);
    }
    return path;
  };

  for (const a of tree.order) {
    for (const b of neighboursOf(a)) {
      if (a > b || tree.parent.get(a) === b || tree.parent.get(b) === a) {
        continue;
      }
      const fromA = pathToRoot(a);
      const fromB = pathToRoot(b);
      const common = fromA.find((id) => fromB.includes(id))!;
      // a → … → common → … → b, then the closing bond b–a
      const ring = [
        ...fromA.slice(0, fromA.indexOf(common) + 1),
        ...fromB.slice(0, fromB.indexOf(common)).reverse(),
      ];
      if (ring.every((id) => !rings.has(id))) {
        for (const id of ring) {
          rings.set(id, ring);
        }
      }
    }
  }

  return rings;
}
