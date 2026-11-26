import { neighbours, type AtomId, type Molecule } from "../molecule";
import { bondEnds, chirality, IMPLICIT_H, stereoNeighbours } from "../stereo";
import type { Layout } from "./layout";
import {
  add,
  cross,
  distance,
  dot,
  length,
  normalize,
  scale,
  sub,
  X,
  Z,
  ZERO,
  type Vec3,
} from "./vec";

// Passes over the stereocentres: fixing one can mirror another in its branch
const MAX_PASSES = 4;

// A flat centre's branches tilt this far out of plane (like wedge and hash)
const TILT = (55 * Math.PI) / 180;

// A flat centre with an implied hydrogen is bent into a shallow pyramid
const PYRAMID = (20 * Math.PI) / 180;

/** Below this chirality (unit directions), a centre is effectively flat */
const FLAT = 0.15;

/** Branches up to this many atoms (OH, CH3, NH2…) may be swung out of the way */
const SMALL_BRANCH = 4;

/** A small branch closer than this (Å) to another atom is moved */
const CROWDED = 1.0;

/** A swung branch keeps at least ~70° from its attachment's other bonds */
const MAX_BOND_COS = Math.cos((70 * Math.PI) / 180);

/** Directions spread evenly over a sphere, to try a branch along */
const SPHERE: Vec3[] = Array.from({ length: 96 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 96;
  const r = Math.sqrt(1 - y * y);
  const theta = i * Math.PI * (3 - Math.sqrt(5));
  return { x: r * Math.cos(theta), y, z: r * Math.sin(theta) };
});

/**
 * Makes the textbook layout show the chosen stereochemistry:
 *
 * - A stereo double bond's substituents are set at 120° on the right sides
 *   (a straight chain through it would hide cis/trans).
 * - A stereocentre drawn flat (the textbook cross) has two small branches
 *   tilted out of the plane, one towards and one away from the viewer, like
 *   wedge and hash bonds; a ring atom with one free branch tilts that out of
 *   the ring. Either way round, whichever shows the chosen hand.
 * - A stereocentre with depth but the wrong way round has two branches
 *   swapped by a mirror (or a ring atom's one branch mirrored through the
 *   ring).
 *
 * Branches that loop back (rings) can't be moved, so a ring-fusion atom
 * whose hydrogen is only implied (cholesterol's CH bridgeheads, before
 * Fill H) is left as laid out; realistic mode and the 2D diagram still show
 * it.
 */
export function applyStereo(molecule: Molecule, layout: Layout): Layout {
  const positions = new Map(layout);
  if (
    !molecule.atoms.some((atom) => atom.parity) &&
    !molecule.bonds.some((bond) => bond.stereo)
  ) {
    return positions;
  }

  // Atoms reachable from `start` without passing `pivot`, or null if that
  // leads back round to `pivot`'s other side (a ring)
  const branch = (pivot: AtomId, start: AtomId, avoid: AtomId[] = []) => {
    const seen = new Set([start]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      for (const next of neighbours(molecule, queue[i]!)) {
        if (next === pivot) {
          if (queue[i] !== start) {
            return null;
          }
          continue;
        }
        if (avoid.includes(next)) {
          return null;
        }
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return [...seen];
  };
  const at = (id: AtomId) => positions.get(id)!;
  const transform = (ids: AtomId[], move: (p: Vec3) => Vec3) => {
    for (const id of ids) {
      positions.set(id, move(at(id)));
    }
  };
  // Rigidly turns a branch about `pivot` so `from` points along `to`
  const turnBranch = (
    ids: AtomId[],
    pivot: Vec3,
    from: Vec3,
    to: Vec3,
    fallbackAxis: Vec3,
  ) => {
    const axis = cross(from, to);
    const sin = length(axis);
    const cos = dot(from, to);
    if (sin < 1e-6) {
      if (cos < 0) {
        transform(ids, (p) =>
          add(pivot, rotate(sub(p, pivot), fallbackAxis, -1, 0)),
        );
      }
      return;
    }
    const k = scale(axis, 1 / sin);
    transform(ids, (p) => add(pivot, rotate(sub(p, pivot), k, cos, sin)));
  };
  const mirror = (ids: AtomId[], through: Vec3, normal: Vec3) =>
    transform(ids, (p) =>
      sub(p, scale(normal, 2 * dot(sub(p, through), normal))),
    );

  // Double bonds first: rigid rotations and mirrors keep cis/trans anyway
  for (const bond of molecule.bonds) {
    const ends = bond.stereo ? bondEnds(molecule, bond) : null;
    if (!bond.stereo || !ends) {
      continue;
    }
    const axis = normalize(sub(at(bond.b), at(bond.a)));
    const plane = Math.abs(axis.z) > 0.9 ? X : Z;
    const side = normalize(cross(plane, axis));
    const place = (
      end: AtomId,
      other: AtomId,
      substituents: AtomId[],
      referenceUp: boolean,
    ) => {
      const out = normalize(sub(at(end), at(other)));
      substituents.forEach((id, i) => {
        if (id === IMPLICIT_H) {
          return;
        }
        // The reference (first) goes on one side, the other opposite
        const up = i === 0 ? referenceUp : !referenceUp;
        const target = normalize(
          add(scale(out, 0.5), scale(side, ((up ? 1 : -1) * Math.sqrt(3)) / 2)),
        );
        const moving = branch(end, id, [other]);
        if (moving) {
          turnBranch(
            moving,
            at(end),
            normalize(sub(at(id), at(end))),
            target,
            plane,
          );
        }
      });
    };
    place(bond.a, bond.b, ends.a, true);
    place(bond.b, bond.a, ends.b, bond.stereo === "cis");
  }

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let fixedAll = true;
    for (const atom of molecule.atoms) {
      const order = atom.parity ? stereoNeighbours(molecule, atom.id) : null;
      if (!atom.parity || !order) {
        continue;
      }
      const centre = at(atom.id);
      const handedness = () =>
        chirality(
          centre,
          order.map((id) => (id === IMPLICIT_H ? undefined : at(id))),
        );
      const shown = () => (handedness() > 0 ? "cw" : "ccw");
      const explicit = order.filter((id) => id !== IMPLICIT_H);
      const flat = Math.abs(handedness()) < FLAT;
      if (!flat && shown() === atom.parity) {
        continue;
      }
      fixedAll = false;
      const free = explicit
        .map((id) => ({ id, ids: branch(atom.id, id) }))
        .filter((b): b is { id: AtomId; ids: AtomId[] } => b.ids !== null)
        // Smallest branches first, so other stereocentres are rarely moved
        .sort((p, q) => p.ids.length - q.ids.length);
      const direction = (id: AtomId) => normalize(sub(at(id), centre));

      if (flat) {
        // Give the centre depth, like wedge and hash bonds:
        // - four drawn neighbours: the two smallest branches move to the
        //   side away from the other two, one tilted up and one down
        // - an implied hydrogen and no ring through the centre: all three
        //   branches tilt slightly the same way (a shallow pyramid), so the
        //   hydrogen points out the other side
        // - an implied hydrogen on a ring atom: its free branch tilts out of
        //   the ring
        // Whichever way shows the chosen hand: tried one way, then the other
        const normal = planeNormal(explicit.map(direction));
        const original = new Map(explicit.map((id) => [id, direction(id)]));
        const pyramid =
          explicit.length === 3 && free.length === explicit.length;
        const moves = pyramid
          ? free
          : free.slice(0, explicit.length === 4 ? 2 : 1);
        const staying = explicit.filter(
          (id) => !moves.some((b) => b.id === id),
        );
        const towards = (b: { id: AtomId }) => {
          if (explicit.length !== 4) {
            return original.get(b.id)!;
          }
          const sum = staying
            .map((id) => original.get(id)!)
            .reduce((total, d) => add(total, d), ZERO);
          // Opposite the staying pair; if they're opposite each other, the
          // side the first moving branch is already on
          if (length(sum) > 0.3) {
            return normalize(scale(sum, -1));
          }
          const across = normalize(cross(normal, original.get(staying[0]!)!));
          return dot(across, original.get(moves[0]!.id)!) >= 0
            ? across
            : scale(across, -1);
        };
        const tilt = (sign: number) => {
          moves.forEach((b, i) => {
            const up = pyramid ? sign : i === 0 ? sign : -sign;
            const angle = pyramid ? PYRAMID : TILT;
            const target = normalize(
              add(
                scale(towards(b), Math.cos(angle)),
                scale(normal, up * Math.sin(angle)),
              ),
            );
            turnBranch(b.ids, centre, direction(b.id), target, normal);
          });
        };
        if (moves.length > 0) {
          tilt(1);
          if (shown() !== atom.parity) {
            tilt(-1);
          }
        }
        continue;
      }

      if (free.length >= 2) {
        // Swap two branches by mirroring through the plane between them
        const [first, second] = free as [
          { id: AtomId; ids: AtomId[] },
          { id: AtomId; ids: AtomId[] },
        ];
        const normal = normalize(
          sub(direction(first.id), direction(second.id)),
        );
        mirror([...first.ids, ...second.ids], centre, normal);
      } else if (free.length === 1) {
        // A ring atom: mirror its one branch through the ring's local plane
        const fixed = explicit.filter((id) => id !== free[0]!.id);
        if (fixed.length < 2) {
          continue;
        }
        const normal = normalize(
          cross(direction(fixed[0]!), direction(fixed[1]!)),
        );
        mirror(free[0]!.ids, centre, normal);
      }
    }
    if (fixedAll) {
      break;
    }
  }

  // Tilting crowded centres (fused rings, sugars) can push a small branch
  // into something. Swing each such branch round its attachment to the
  // roomiest direction that keeps sensible angles and every chosen
  // configuration.
  const stereoBondEnds = new Set(
    molecule.bonds.filter((b) => b.stereo).flatMap((b) => [b.a, b.b]),
  );
  for (const atom of molecule.atoms) {
    for (const host of neighbours(molecule, atom.id)) {
      const moving = branch(host, atom.id);
      if (
        !moving ||
        moving.length > SMALL_BRANCH ||
        stereoBondEnds.has(host) ||
        moving.some(
          (id) =>
            stereoBondEnds.has(id) ||
            molecule.atoms.find((a) => a.id === id)?.parity,
        )
      ) {
        continue;
      }
      const roomFor = () => {
        let room = Infinity;
        for (const [id, p] of positions) {
          if (id === host || moving.includes(id)) {
            continue;
          }
          for (const m of moving) {
            room = Math.min(room, distance(p, at(m)));
          }
        }
        return room;
      };
      if (roomFor() >= CROWDED) {
        continue;
      }
      const pivot = at(host);
      const hostAtom = molecule.atoms.find((a) => a.id === host)!;
      const order = hostAtom.parity ? stereoNeighbours(molecule, host) : null;
      const others = neighbours(molecule, host)
        .filter((id) => id !== atom.id)
        .map((id) => normalize(sub(at(id), pivot)));
      const start = normalize(sub(at(atom.id), pivot));
      let best = { direction: start, room: roomFor() };
      for (const candidate of SPHERE) {
        if (others.some((d) => dot(d, candidate) > MAX_BOND_COS)) {
          continue;
        }
        turnBranch(
          moving,
          pivot,
          normalize(sub(at(atom.id), pivot)),
          candidate,
          Z,
        );
        const keepsHand =
          !hostAtom.parity ||
          !order ||
          (() => {
            const c = chirality(
              pivot,
              order.map((id) => (id === IMPLICIT_H ? undefined : at(id))),
            );
            return (
              Math.abs(c) >= FLAT && (c > 0 ? "cw" : "ccw") === hostAtom.parity
            );
          })();
        const room = roomFor();
        if (keepsHand && room > best.room) {
          best = { direction: candidate, room };
        }
      }
      turnBranch(
        moving,
        pivot,
        normalize(sub(at(atom.id), pivot)),
        best.direction,
        Z,
      );
    }
  }

  return positions;
}

/** Rodrigues' rotation of `v` about unit `axis`, given the angle's cos/sin */
function rotate(v: Vec3, axis: Vec3, cos: number, sin: number): Vec3 {
  return add(
    add(scale(v, cos), scale(cross(axis, v), sin)),
    scale(axis, dot(axis, v) * (1 - cos)),
  );
}

/** Normal of the plane a set of directions (mostly) lie in */
function planeNormal(directions: Vec3[]): Vec3 {
  let best = Z;
  let bestSize = 0;
  for (let i = 0; i < directions.length; i++) {
    for (let j = i + 1; j < directions.length; j++) {
      const n = cross(directions[i]!, directions[j]!);
      if (length(n) > bestSize) {
        bestSize = length(n);
        best = n;
      }
    }
  }
  return bestSize > 1e-6 ? normalize(best) : Z;
}
