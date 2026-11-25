import type { ElementSymbol } from "../../src/core/elements";
import { MoleculeBuilder } from "../../src/core/builder";
import type { Molecule } from "../../src/core/molecule";

export {
  MoleculeBuilder as Builder,
  bondId as bond,
} from "../../src/core/builder";

/** Straight carbon chain; returns the builder and carbon ids in order */
export function chain(length: number) {
  const builder = new MoleculeBuilder("C");
  const ids = [1, ...builder.chain(1, length - 1)];
  return { builder, ids };
}

export function elementCounts(molecule: Molecule) {
  const counts: Partial<Record<ElementSymbol, number>> = {};
  for (const atom of molecule.atoms) {
    counts[atom.element] = (counts[atom.element] ?? 0) + 1;
  }
  return counts;
}
