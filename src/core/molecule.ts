import { defaultCharge, valenceFor, type ElementSymbol } from "./elements";

export type AtomId = number;
export type BondId = number;
export type BondOrder = 1 | 2 | 3;

/**
 * Handedness of a stereocentre: looking from its lowest-id neighbour (an
 * empty slot, as an implicit hydrogen, counts as id 0) towards it, the other
 * three in ascending id order run clockwise or anticlockwise. See stereo.ts.
 */
export type Parity = "cw" | "ccw";

/**
 * Configuration of a double bond: whether the lowest-id neighbour at each
 * end (an implicit hydrogen counting as id 0) is on the same side.
 */
export type BondStereo = "cis" | "trans";

export interface Atom {
  readonly id: AtomId;
  readonly element: ElementSymbol;
  /** Set only on a stereocentre whose configuration the user has chosen */
  readonly parity?: Parity;
  /** Formal charge; absent means 0 */
  readonly charge?: number;
}

export interface Bond {
  readonly id: BondId;
  readonly a: AtomId;
  readonly b: AtomId;
  readonly order: BondOrder;
  /** Set only on a double bond whose configuration the user has chosen */
  readonly stereo?: BondStereo;
}

/**
 * Immutable molecular graph. Edits return a new Molecule, so old values can
 * be kept as undo snapshots. Atoms and bonds share one id counter.
 */
export interface Molecule {
  readonly atoms: readonly Atom[];
  readonly bonds: readonly Bond[];
  readonly nextId: number;
}

export const EMPTY_MOLECULE: Molecule = { atoms: [], bonds: [], nextId: 1 };

/** A new atom of `element`, with its fixed charge if it's a metal */
export function newAtom(id: AtomId, element: ElementSymbol): Atom {
  const charge = defaultCharge(element);
  return charge === 0 ? { id, element } : { id, element, charge };
}

export function createMolecule(element: ElementSymbol): Molecule {
  return { atoms: [newAtom(1, element)], bonds: [], nextId: 2 };
}

export function getAtom(molecule: Molecule, id: AtomId): Atom {
  const atom = molecule.atoms.find((atom) => atom.id === id);
  if (!atom) {
    throw new Error(`Unknown atom ${id}`);
  }
  return atom;
}

export function getBond(molecule: Molecule, id: BondId): Bond {
  const bond = molecule.bonds.find((bond) => bond.id === id);
  if (!bond) {
    throw new Error(`Unknown bond ${id}`);
  }
  return bond;
}

export function bondsOf(molecule: Molecule, atomId: AtomId): Bond[] {
  return molecule.bonds.filter(
    (bond) => bond.a === atomId || bond.b === atomId,
  );
}

export function otherAtom(bond: Bond, atomId: AtomId): AtomId {
  return bond.a === atomId ? bond.b : bond.a;
}

export function neighbours(molecule: Molecule, atomId: AtomId): AtomId[] {
  return bondsOf(molecule, atomId).map((bond) => otherAtom(bond, atomId));
}

export function bondBetween(
  molecule: Molecule,
  a: AtomId,
  b: AtomId,
): Bond | undefined {
  return molecule.bonds.find(
    (bond) => (bond.a === a && bond.b === b) || (bond.a === b && bond.b === a),
  );
}

export function usedSlots(molecule: Molecule, atomId: AtomId): number {
  return bondsOf(molecule, atomId).reduce((sum, bond) => sum + bond.order, 0);
}

export function chargeOf(atom: Atom): number {
  return atom.charge ?? 0;
}

/** Bond slots the atom has at its charge */
export function valenceOf(molecule: Molecule, atomId: AtomId): number {
  const atom = getAtom(molecule, atomId);
  return valenceFor(atom.element, chargeOf(atom));
}

export function freeSlots(molecule: Molecule, atomId: AtomId): number {
  return valenceOf(molecule, atomId) - usedSlots(molecule, atomId);
}

/** Sum of every atom's charge */
export function netCharge(molecule: Molecule): number {
  return molecule.atoms.reduce((sum, atom) => sum + chargeOf(atom), 0);
}

export function attachedHydrogens(
  molecule: Molecule,
  atomId: AtomId,
): AtomId[] {
  return neighbours(molecule, atomId).filter(
    (id) => getAtom(molecule, id).element === "H",
  );
}

/** Empty bond slots across the whole molecule */
export function totalFreeSlots(molecule: Molecule): number {
  return molecule.atoms.reduce(
    (sum, atom) => sum + freeSlots(molecule, atom.id),
    0,
  );
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** A copy of the atom with its parity set, or removed for null */
export function withParity(atom: Atom, parity: Parity | null): Atom {
  const copy: Mutable<Atom> = { ...atom };
  if (parity) {
    copy.parity = parity;
  } else {
    delete copy.parity;
  }
  return copy;
}

/** A copy of the atom with its charge set (0 removes it) */
export function withCharge(atom: Atom, charge: number): Atom {
  const copy: Mutable<Atom> = { ...atom };
  if (charge !== 0) {
    copy.charge = charge;
  } else {
    delete copy.charge;
  }
  return copy;
}

/** A copy of the bond with its cis/trans set, or removed for null */
export function withBondStereo(bond: Bond, stereo: BondStereo | null): Bond {
  const copy: Mutable<Bond> = { ...bond };
  if (stereo) {
    copy.stereo = stereo;
  } else {
    delete copy.stereo;
  }
  return copy;
}
