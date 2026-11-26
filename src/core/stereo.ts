import {
  add,
  cross,
  dot,
  normalize,
  rejection,
  scale,
  sub,
  type Vec3,
} from "./layout/vec";
import {
  bondsOf,
  freeSlots,
  getAtom,
  getBond,
  otherAtom,
  type AtomId,
  type Bond,
  type BondStereo,
  type Molecule,
  type Parity,
  withBondStereo,
  withParity,
} from "./molecule";

/*
 * Stereochemistry is stored as shape, not as R/S or E/Z, because those
 * labels depend on CIP priorities that a distant edit can change while the
 * shape stays the same. R/S and E/Z are worked out by the chemistry worker.
 *
 * Both are defined against a reference order of neighbours: ascending atom
 * id, with an empty slot (an implicit hydrogen) counting as id 0.
 */

/** An implicit hydrogen (empty slot) in a reference order */
export const IMPLICIT_H = 0;

const flip = <T extends Parity | BondStereo>(value: T): T =>
  (value === "cw"
    ? "ccw"
    : value === "ccw"
      ? "cw"
      : value === "cis"
        ? "trans"
        : "cis") as T;

/**
 * The four neighbours of a possible tetrahedral stereocentre in reference
 * order, or null if it can't be one: not four neighbours, more than one empty
 * slot, or a double or triple bond.
 */
export function stereoNeighbours(
  molecule: Molecule,
  atomId: AtomId,
): AtomId[] | null {
  const bonds = bondsOf(molecule, atomId);
  if (bonds.some((bond) => bond.order !== 1)) {
    return null;
  }
  const empty = freeSlots(molecule, atomId);
  const ids = bonds.map((bond) => otherAtom(bond, atomId));
  if (empty > 1 || ids.length + empty !== 4) {
    return null;
  }
  return [...(empty === 1 ? [IMPLICIT_H] : []), ...ids.sort((a, b) => a - b)];
}

/** Whether `to` is an even permutation of `from` (same members) */
export function isEvenPermutation(
  from: readonly number[],
  to: readonly number[],
): boolean {
  const position = new Map(from.map((id, i) => [id, i]));
  const order = to.map((id) => position.get(id)!);
  let swaps = 0;
  for (let i = 0; i < order.length; i++) {
    while (order[i] !== i) {
      const j = order[i]!;
      [order[i], order[j]] = [order[j]!, order[i]!];
      swaps++;
    }
  }
  return swaps % 2 === 0;
}

/**
 * The same handedness expressed against a different ordering of the same
 * neighbours: an odd reordering flips clockwise and anticlockwise.
 */
export function reorderParity(
  parity: Parity,
  from: readonly number[],
  to: readonly number[],
): Parity {
  return isEvenPermutation(from, to) ? parity : flip(parity);
}

/** Reference order with hydrogens (explicit too) as 0; null if two */
export function withHydrogenAsZero(
  molecule: Molecule,
  order: readonly AtomId[],
): number[] | null {
  const mapped = order.map((id) =>
    id !== IMPLICIT_H && getAtom(molecule, id).element === "H"
      ? IMPLICIT_H
      : id,
  );
  return mapped.filter((id) => id === IMPLICIT_H).length > 1 ? null : mapped;
}

/**
 * A stereocentre's parity against its non-hydrogen neighbours (any hydrogen
 * as 0), so adding or removing an explicit hydrogen leaves it unchanged.
 * Used where hydrogens don't matter: SMILES, comparing compounds.
 */
export function heavyParity(
  molecule: Molecule,
  atomId: AtomId,
): { parity: Parity; order: number[] } | null {
  const atom = getAtom(molecule, atomId);
  const order = stereoNeighbours(molecule, atomId);
  if (!atom.parity || !order) {
    return null;
  }
  const heavy = withHydrogenAsZero(molecule, order);
  if (!heavy) {
    return null;
  }
  const sorted = [...heavy].sort((a, b) => a - b);
  return {
    parity: reorderParity(atom.parity, heavy, sorted),
    order: sorted,
  };
}

/**
 * The substituents at each end of a possible stereo double bond (an empty
 * slot as 0), each end sorted, or null if it can't be one: not a double
 * bond, or an end without exactly two substituents.
 */
export function bondEnds(
  molecule: Molecule,
  bond: Bond,
): { a: AtomId[]; b: AtomId[] } | null {
  if (bond.order !== 2) {
    return null;
  }
  const end = (atomId: AtomId, other: AtomId) => {
    const ids = bondsOf(molecule, atomId)
      .map((b) => otherAtom(b, atomId))
      .filter((id) => id !== other);
    const all = [
      ...Array<number>(freeSlots(molecule, atomId)).fill(IMPLICIT_H),
      ...ids,
    ].sort((x, y) => x - y);
    return all.length === 2 ? all : null;
  };
  const a = end(bond.a, bond.b);
  const b = end(bond.b, bond.a);
  return a && b ? { a, b } : null;
}

/** A double bond's configuration with hydrogens (explicit too) as 0 */
export function heavyBondStereo(
  molecule: Molecule,
  bond: Bond,
): BondStereo | null {
  const ends = bondEnds(molecule, bond);
  if (!bond.stereo || !ends) {
    return null;
  }
  let stereo = bond.stereo;
  for (const side of [ends.a, ends.b]) {
    const heavy = withHydrogenAsZero(molecule, side);
    // The reference was the lowest id; with hydrogens as 0 it may now be
    // the other substituent, which is on the opposite side
    if (heavy && Math.min(...heavy) !== heavy[0]) {
      stereo = flip(stereo);
    }
  }
  return stereo;
}

/**
 * Matches an atom's old neighbours to its new ones: identical ids stay, and
 * one neighbour may be swapped for another (an implicit hydrogen replaced
 * by a new atom, or a removed atom leaving an empty slot). Null if more
 * changed than that.
 */
function matchNeighbours(
  before: readonly AtomId[],
  after: readonly AtomId[],
): Map<AtomId, AtomId> | null {
  const gone = before.filter((id) => !after.includes(id));
  const added = after.filter((id) => !before.includes(id));
  if (gone.length !== added.length || gone.length > 1) {
    return null;
  }
  const map = new Map(before.map((id) => [id, id]));
  if (gone.length === 1) {
    map.set(gone[0]!, added[0]!);
  }
  return map;
}

/**
 * Keeps stereochemistry right through an edit from `before` to `after`.
 * Where one neighbour takes another's place (an atom filling an empty slot,
 * or a removed atom leaving one) the shape is kept and the stored value is
 * re-expressed against the new reference order. Anything that can no longer
 * have that configuration, or changed too much to tell, loses it.
 */
export function carryStereo(before: Molecule, after: Molecule): Molecule {
  let changed = false;

  const atoms = after.atoms.map((atom) => {
    if (!atom.parity) {
      return atom;
    }
    const now = stereoNeighbours(after, atom.id);
    const existed = before.atoms.some((a) => a.id === atom.id);
    const then = existed ? stereoNeighbours(before, atom.id) : now;
    const map = now && then ? matchNeighbours(then, now) : null;
    if (!now || !then || !map) {
      changed = true;
      return withParity(atom, null);
    }
    const parity = reorderParity(
      atom.parity,
      then.map((id) => map.get(id)!),
      now,
    );
    if (parity === atom.parity) {
      return atom;
    }
    changed = true;
    return { ...atom, parity };
  });

  const bonds = after.bonds.map((bond) => {
    if (!bond.stereo) {
      return bond;
    }
    const now = bondEnds(after, bond);
    const existed = before.bonds.find((b) => b.id === bond.id);
    const then = existed ? bondEnds(before, existed) : now;
    let stereo: BondStereo | null = now && then ? bond.stereo : null;
    for (const side of ["a", "b"] as const) {
      if (!stereo || !now || !then) {
        break;
      }
      const map = matchNeighbours(then[side], now[side]);
      if (!map) {
        stereo = null;
        break;
      }
      // Which old substituent became the new reference (the lowest id)?
      const reference = now[side][0]!;
      const from = then[side].find((id) => map.get(id) === reference);
      if (from !== then[side][0]) {
        stereo = flip(stereo);
      }
    }
    if (stereo === bond.stereo) {
      return bond;
    }
    changed = true;
    return withBondStereo(bond, stereo);
  });

  return changed ? { ...after, atoms, bonds } : after;
}

/** Whether an atom could carry a parity at all (four single-bonded neighbours) */
export const canHaveParity = (molecule: Molecule, atomId: AtomId) =>
  stereoNeighbours(molecule, atomId) !== null;

/** Whether a bond could carry cis/trans at all */
export const canHaveBondStereo = (molecule: Molecule, bondId: number) =>
  bondEnds(molecule, getBond(molecule, bondId)) !== null;

/**
 * The parity that atom positions show, for neighbours in reference order.
 * A missing first position (an implicit hydrogen) is taken to point away
 * from the other three.
 */
export function parityFromPositions(
  centre: Vec3,
  positions: readonly (Vec3 | undefined)[],
): Parity {
  return chirality(centre, positions) > 0 ? "cw" : "ccw";
}

/**
 * How clearly positions show a handedness: positive for "cw", negative for
 * "ccw", near 0 when the neighbours are flat around the centre. Uses unit
 * directions, so it doesn't depend on bond lengths.
 */
export function chirality(
  centre: Vec3,
  positions: readonly (Vec3 | undefined)[],
): number {
  const [first, p1, p2, p3] = positions.map((p) =>
    p ? normalize(sub(p, centre)) : undefined,
  );
  const d0 = first ?? normalize(scale(add(add(p1!, p2!), p3!), -1));
  // Looking from the first neighbour towards the centre: are the others
  // clockwise?
  const view = scale(d0, -1);
  const turn = cross(sub(p2!, p1!), sub(p3!, p1!));
  return dot(turn, view);
}

/** Whether the two references across a double bond are on the same side */
export function bondStereoFromPositions(
  a: Vec3,
  b: Vec3,
  referenceA: Vec3,
  referenceB: Vec3,
): BondStereo {
  const axis = normalize(sub(b, a));
  return dot(
    rejection(sub(referenceA, a), axis),
    rejection(sub(referenceB, b), axis),
  ) > 0
    ? "cis"
    : "trans";
}

/**
 * Identifies the compound a molecule stands for, stereo included. Empty
 * slots count as hydrogen, so explicit hydrogens don't change it: only the
 * other atoms, the bonds between them, their charges, and their stereo
 * (expressed with hydrogens as 0, so it survives adding or removing them).
 * Hydrogen ions (H⁺, H⁻) count as other atoms.
 */
export function compoundKey(molecule: Molecule): string {
  const heavy = new Set(
    molecule.atoms
      .filter((atom) => atom.element !== "H" || atom.charge)
      .map((atom) => atom.id),
  );
  if (heavy.size === 0) {
    // Hydrogen on its own, or bonded to another, is H₂ either way
    return molecule.atoms.length === 0 ? "" : "H2";
  }
  const atoms = molecule.atoms
    .filter((atom) => heavy.has(atom.id))
    .map((atom) => {
      const stereo = heavyParity(molecule, atom.id);
      const charge = atom.charge ? `^${atom.charge}` : "";
      return `${atom.id}${atom.element}${charge}${stereo ? `@${stereo.parity}` : ""}`;
    });
  const bonds = molecule.bonds
    .filter((bond) => heavy.has(bond.a) && heavy.has(bond.b))
    .map((bond) => {
      const stereo = heavyBondStereo(molecule, bond);
      return `${bond.a}-${bond.b}:${bond.order}${stereo ? `/${stereo}` : ""}`;
    });
  return `${atoms.join(",")}|${bonds.join(",")}`;
}

/**
 * The stored parity that gives `heavy` when expressed with hydrogens as 0
 * (the inverse of heavyParity), or null if the atom can't be a centre.
 */
export function parityForHeavy(
  molecule: Molecule,
  atomId: AtomId,
  heavy: Parity,
): Parity | null {
  const order = stereoNeighbours(molecule, atomId);
  const mapped = order && withHydrogenAsZero(molecule, order);
  if (!order || !mapped) {
    return null;
  }
  const sorted = [...mapped].sort((a, b) => a - b);
  return reorderParity(heavy, sorted, mapped);
}

/** The stored cis/trans that gives `heavy` with hydrogens as 0 */
export function bondStereoForHeavy(
  molecule: Molecule,
  bond: Bond,
  heavy: BondStereo,
): BondStereo | null {
  // Expressing with hydrogens as 0 flips per end independently of the value,
  // so applying it to "cis" tells us whether it flips at all
  const asCis = heavyBondStereo(molecule, { ...bond, stereo: "cis" });
  if (!asCis) {
    return null;
  }
  return asCis === "cis" ? heavy : flip(heavy);
}
