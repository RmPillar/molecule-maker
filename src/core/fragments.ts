import { getAtom, neighbours, type AtomId, type Molecule } from "./molecule";

/** Just the given atoms and the bonds between them, ids unchanged */
export function subMolecule(
  molecule: Molecule,
  ids: readonly AtomId[],
): Molecule {
  const keep = new Set(ids);
  return {
    atoms: molecule.atoms.filter((atom) => keep.has(atom.id)),
    bonds: molecule.bonds.filter(
      (bond) => keep.has(bond.a) && keep.has(bond.b),
    ),
    nextId: molecule.nextId,
  };
}

/**
 * Connected components of the molecule, ignoring the `excluded` atoms.
 * Each component is sorted by id, and components are ordered by their
 * smallest id so results are deterministic.
 */
export function connectedComponents(
  molecule: Molecule,
  excluded: ReadonlySet<AtomId> = new Set(),
): AtomId[][] {
  const seen = new Set<AtomId>(excluded);
  const components: AtomId[][] = [];

  for (const { id: start } of molecule.atoms) {
    if (seen.has(start)) {
      continue;
    }

    const component: AtomId[] = [];
    const queue = [start];
    seen.add(start);

    while (queue.length > 0) {
      const current = queue.pop()!;
      component.push(current);

      for (const next of neighbours(molecule, current)) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }

    components.push(component.sort((a, b) => a - b));
  }

  return components.sort((a, b) => a[0]! - b[0]!);
}

/** The connected piece (molecule or ion) containing `atomId`, sorted by id */
export function pieceOf(molecule: Molecule, atomId: AtomId): AtomId[] {
  return connectedComponents(molecule).find((piece) => piece.includes(atomId))!;
}

export interface RemovalFragments {
  /** Pieces left behind that the user may need to choose between */
  readonly fragments: AtomId[][];
  /** Lone hydrogens that were only attached to the removed atom */
  readonly orphanedHydrogens: AtomId[];
}

/**
 * What would be left of the atom's own piece if `atomId` were removed. Other
 * pieces (separate ions in a salt) aren't affected.
 */
export function removalFragments(
  molecule: Molecule,
  atomId: AtomId,
): RemovalFragments {
  const fragments: AtomId[][] = [];
  const orphanedHydrogens: AtomId[] = [];
  const piece = new Set(pieceOf(molecule, atomId));
  const others = molecule.atoms
    .map((atom) => atom.id)
    .filter((id) => !piece.has(id));

  for (const component of connectedComponents(
    molecule,
    new Set([atomId, ...others]),
  )) {
    const [only] = component;
    if (
      component.length === 1 &&
      only !== undefined &&
      getAtom(molecule, only).element === "H"
    ) {
      orphanedHydrogens.push(only);
    } else {
      fragments.push(component);
    }
  }

  return { fragments, orphanedHydrogens };
}
