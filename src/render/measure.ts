import type { Layout } from "../core/layout/layout";
import type { BondId, Molecule } from "../core/molecule";

/** Each bond's length in a layout, in ångströms; bonds with an unplaced end are left out */
export function bondLengths(
  molecule: Molecule,
  layout: Layout,
): Map<BondId, number> {
  const lengths = new Map<BondId, number>();
  for (const bond of molecule.bonds) {
    const a = layout.get(bond.a);
    const b = layout.get(bond.b);
    if (a && b) {
      lengths.set(bond.id, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
    }
  }
  return lengths;
}

/** A bond length as labelled, e.g. "1.54 Å" */
export function formatLength(angstroms: number): string {
  return `${angstroms.toFixed(2)} Å`;
}
