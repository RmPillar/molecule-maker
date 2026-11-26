import type { ElementSymbol } from "../core/elements";
import type { Layout } from "../core/layout/layout";
import {
  attachedHydrogens,
  bondsOf,
  chargeOf,
  getAtom,
  neighbours,
  otherAtom,
  type AtomId,
  type Bond,
  type Molecule,
} from "../core/molecule";

// What the stick (skeletal formula) style draws, as in the info panel's
// drawing: carbons are bare corners, and hydrogens on another atom are
// folded into its label ("OH", "NH₂") rather than drawn

/** A label drawn in place of an atom's ball */
export interface StickLabel {
  readonly element: ElementSymbol;
  /** Hydrogens folded into the label */
  readonly hydrogens: number;
  readonly charge: number;
  /** "HO" rather than "OH", so the hydrogens sit away from the bonds */
  readonly hydrogensFirst: boolean;
}

/** A hydrogen on another element is folded into that atom's label */
export function hiddenInStick(molecule: Molecule, id: AtomId): boolean {
  return (
    getAtom(molecule, id).element === "H" &&
    neighbours(molecule, id).some(
      (other) => getAtom(molecule, other).element !== "H",
    )
  );
}

/** A bond to a folded-in hydrogen isn't drawn */
export function bondHiddenInStick(molecule: Molecule, bond: Bond): boolean {
  return hiddenInStick(molecule, bond.a) || hiddenInStick(molecule, bond.b);
}

/**
 * The label for an atom, or null for a bare corner (an uncharged carbon
 * bonded to something drawn) or a hydrogen folded into another label.
 * `layout` decides which side the hydrogens go.
 */
export function stickLabel(
  molecule: Molecule,
  id: AtomId,
  layout: Layout,
): StickLabel | null {
  const atom = getAtom(molecule, id);
  if (hiddenInStick(molecule, id)) {
    return null;
  }
  const charge = chargeOf(atom);
  const drawnBonds = bondsOf(molecule, id).filter(
    (bond) => !hiddenInStick(molecule, otherAtom(bond, id)),
  );
  if (atom.element === "C" && charge === 0 && drawnBonds.length > 0) {
    return null;
  }

  const hydrogens =
    atom.element === "H"
      ? 0
      : attachedHydrogens(molecule, id).filter((h) =>
          hiddenInStick(molecule, h),
        ).length;
  // Hydrogens go on the left when every bond leaves to the right
  const at = layout.get(id);
  const hydrogensFirst =
    hydrogens > 0 &&
    at !== undefined &&
    drawnBonds.length > 0 &&
    drawnBonds.every((bond) => {
      const other = layout.get(otherAtom(bond, id));
      return other !== undefined && other.x - at.x > 1e-3;
    });
  return { element: atom.element, hydrogens, charge, hydrogensFirst };
}

/** A stable key for a label, for caching its texture */
export function stickLabelKey(label: StickLabel): string {
  return `${label.hydrogensFirst ? "H" : ""}${label.element}:${label.hydrogens}:${label.charge}`;
}
