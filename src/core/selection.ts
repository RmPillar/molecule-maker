import type { AtomId, BondId } from "./molecule";

/** Something the user can hover or click in the 3D view */
export type PickTarget =
  | { readonly kind: "atom"; readonly id: AtomId }
  | { readonly kind: "bond"; readonly id: BondId };

export const sameTarget = (a: PickTarget | null, b: PickTarget | null) =>
  a?.kind === b?.kind && a?.id === b?.id;

/** Shown while the user chooses which piece to keep after a removal */
export interface FragmentPreview {
  readonly fragments: readonly (readonly AtomId[])[];
  /** Index of the fragment under the pointer, if any */
  readonly active: number | null;
  /** Atoms that go regardless of the choice */
  readonly removing: readonly AtomId[];
}
