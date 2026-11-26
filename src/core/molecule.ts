import { ELEMENTS, type ElementSymbol } from "./elements";

export type AtomId = number;
export type BondId = number;
export type BondOrder = 1 | 2 | 3;

export interface Atom {
  readonly id: AtomId;
  readonly element: ElementSymbol;
}

export interface Bond {
  readonly id: BondId;
  readonly a: AtomId;
  readonly b: AtomId;
  readonly order: BondOrder;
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

export function createMolecule(element: ElementSymbol): Molecule {
  return { atoms: [{ id: 1, element }], bonds: [], nextId: 2 };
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

export function freeSlots(molecule: Molecule, atomId: AtomId): number {
  const { element } = getAtom(molecule, atomId);
  return ELEMENTS[element].valence - usedSlots(molecule, atomId);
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

/**
 * Identifies the compound a molecule stands for. Empty slots count as
 * hydrogen, so explicit hydrogens don't change it: only the other atoms and
 * the bonds between them do.
 */
export function compoundKey(molecule: Molecule): string {
  const heavy = new Set(
    molecule.atoms
      .filter((atom) => atom.element !== "H")
      .map((atom) => atom.id),
  );
  if (heavy.size === 0) {
    // Hydrogen on its own, or bonded to another, is H₂ either way
    return molecule.atoms.length === 0 ? "" : "H2";
  }
  const atoms = molecule.atoms
    .filter((atom) => heavy.has(atom.id))
    .map((atom) => `${atom.id}${atom.element}`);
  const bonds = molecule.bonds
    .filter((bond) => heavy.has(bond.a) && heavy.has(bond.b))
    .map((bond) => `${bond.a}-${bond.b}:${bond.order}`);
  return `${atoms.join(",")}|${bonds.join(",")}`;
}
