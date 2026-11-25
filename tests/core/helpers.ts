import * as edits from "../../src/core/edits";
import type { ElementSymbol } from "../../src/core/elements";
import {
  bondBetween,
  createMolecule,
  type AtomId,
  type BondId,
  type Molecule,
} from "../../src/core/molecule";
import type { RingKind } from "../../src/core/rings";

/** Fluent helper for building test molecules; the first atom has id 1 */
export class Builder {
  molecule: Molecule;

  constructor(element: ElementSymbol = "C") {
    this.molecule = createMolecule(element);
  }

  add(parentId: AtomId, element: ElementSymbol = "C"): AtomId {
    const result = edits.addAtom(this.molecule, parentId, element);
    this.molecule = result.molecule;
    return result.atomId;
  }

  ring(parentId: AtomId, kind: RingKind): AtomId[] {
    const result = edits.addRing(this.molecule, parentId, kind);
    this.molecule = result.molecule;
    return result.atomIds;
  }

  order(a: AtomId, b: AtomId, order: 1 | 2 | 3) {
    this.molecule = edits.setBondOrder(
      this.molecule,
      bond(this.molecule, a, b),
      order,
    ).molecule;
    return this;
  }

  fill() {
    this.molecule = edits.fillHydrogens(this.molecule).molecule;
    return this;
  }
}

export function bond(molecule: Molecule, a: AtomId, b: AtomId): BondId {
  const found = bondBetween(molecule, a, b);
  if (!found) {
    throw new Error(`No bond between ${a} and ${b}`);
  }
  return found.id;
}

/** Straight carbon chain; returns the builder and carbon ids in order */
export function chain(length: number) {
  const builder = new Builder("C");
  const ids = [1];
  for (let i = 1; i < length; i++) {
    ids.push(builder.add(ids[i - 1]!));
  }
  return { builder, ids };
}

export function elementCounts(molecule: Molecule) {
  const counts: Partial<Record<ElementSymbol, number>> = {};
  for (const atom of molecule.atoms) {
    counts[atom.element] = (counts[atom.element] ?? 0) + 1;
  }
  return counts;
}
