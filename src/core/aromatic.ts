import {
  bondBetween,
  getAtom,
  neighbours,
  type AtomId,
  type BondId,
  type Molecule,
} from "./molecule";

/** Elements that can sit in a ring drawn as aromatic */
const RING_ELEMENTS = new Set(["C", "N"]);

export interface AromaticRing {
  /** Atoms in ring order */
  readonly atoms: readonly AtomId[];
  readonly bonds: readonly BondId[];
}

/**
 * Six-membered rings of carbon and nitrogen whose bonds alternate single
 * and double (benzene, phenyl groups, pyridine-like rings). These can be
 * drawn with a circle for the delocalised electrons instead of the double
 * bonds of one Kekulé structure.
 */
export function aromaticRings(molecule: Molecule): AromaticRing[] {
  const eligible = (id: AtomId) =>
    RING_ELEMENTS.has(getAtom(molecule, id).element);
  const rings: AromaticRing[] = [];
  const seen = new Set<string>();

  // Every simple 6-cycle, found by walking from its lowest atom id
  const walk = (path: AtomId[]) => {
    const last = path.at(-1)!;
    for (const next of neighbours(molecule, last)) {
      if (!eligible(next) || next < path[0]!) {
        continue;
      }
      if (path.length === 6) {
        if (next === path[0]) {
          consider(path);
        }
      } else if (!path.includes(next)) {
        walk([...path, next]);
      }
    }
  };

  const consider = (atoms: AtomId[]) => {
    const key = [...atoms].sort((a, b) => a - b).join(",");
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    const bonds = atoms.map((id, i) =>
      bondBetween(molecule, id, atoms[(i + 1) % atoms.length]!)!,
    );
    const alternates = bonds.every(
      (bond, i) =>
        bond.order !== 3 && bond.order !== bonds[(i + 1) % bonds.length]!.order,
    );
    if (alternates) {
      rings.push({ atoms, bonds: bonds.map((bond) => bond.id) });
    }
  };

  for (const atom of molecule.atoms) {
    if (eligible(atom.id)) {
      walk([atom.id]);
    }
  }
  return rings;
}
