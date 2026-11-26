import type { AtomId, BondId } from "./molecule";

/** Something the user can hover or click in the 3D view */
export type PickTarget =
  | { readonly kind: "atom"; readonly id: AtomId }
  | { readonly kind: "bond"; readonly id: BondId };

export const sameTarget = (a: PickTarget | null, b: PickTarget | null) =>
  a?.kind === b?.kind && a?.id === b?.id;

/** Shown while the user picks where a molecule being attached bonds on */
export interface AttachPreview {
  /** The atom it will bond to */
  readonly anchor: AtomId;
  /** Atoms of the molecule being attached */
  readonly incoming: readonly AtomId[];
  /** Incoming atoms that can take the bond */
  readonly eligible: readonly AtomId[];
}

/** Shown while the user chooses which piece to keep after a removal */
export interface FragmentPreview {
  readonly fragments: readonly (readonly AtomId[])[];
  /** Index of the fragment under the pointer, if any */
  readonly active: number | null;
  /** Atoms that go regardless of the choice */
  readonly removing: readonly AtomId[];
}
