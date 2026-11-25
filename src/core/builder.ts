import * as edits from "./edits";
import type { ElementSymbol } from "./elements";
import {
  bondBetween,
  createMolecule,
  type AtomId,
  type BondId,
  type BondOrder,
  type Molecule,
} from "./molecule";
import type { RingKind } from "./rings";

/** Fluent helper for building molecules in code; the first atom has id 1 */
export class MoleculeBuilder {
  molecule: Molecule;

  constructor(element: ElementSymbol = "C") {
    this.molecule = createMolecule(element);
  }

  add(parentId: AtomId, element: ElementSymbol = "C"): AtomId {
    const result = edits.addAtom(this.molecule, parentId, element);
    this.molecule = result.molecule;
    return result.atomId;
  }

  /** Adds a carbon chain hanging off `parentId`; returns its ids in order */
  chain(parentId: AtomId, length: number): AtomId[] {
    const ids: AtomId[] = [];
    let previous = parentId;
    for (let i = 0; i < length; i++) {
      previous = this.add(previous);
      ids.push(previous);
    }
    return ids;
  }

  ring(parentId: AtomId, kind: RingKind): AtomId[] {
    const result = edits.addRing(this.molecule, parentId, kind);
    this.molecule = result.molecule;
    return result.atomIds;
  }

  order(a: AtomId, b: AtomId, order: BondOrder): this {
    this.molecule = edits.setBondOrder(
      this.molecule,
      bondId(this.molecule, a, b),
      order,
    ).molecule;
    return this;
  }

  fill(): this {
    this.molecule = edits.fillHydrogens(this.molecule).molecule;
    return this;
  }
}

export function bondId(molecule: Molecule, a: AtomId, b: AtomId): BondId {
  const found = bondBetween(molecule, a, b);
  if (!found) {
    throw new Error(`No bond between ${a} and ${b}`);
  }
  return found.id;
}
