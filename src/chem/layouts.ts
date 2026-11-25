import { alignTo } from "../core/layout/align";
import type { Layout } from "../core/layout/layout";
import { layoutSimple } from "../core/layout/simple";
import type { Molecule } from "../core/molecule";
import type { DisplayMode } from "../stores/display";

export interface ConformerSource {
  conformer(molecule: Molecule): Promise<Layout | null>;
}

export class NoConformerError extends Error {
  constructor() {
    super("Couldn't calculate a realistic shape for this molecule");
  }
}

/**
 * Positions for `molecule` in the given mode. Realistic shapes are rotated
 * to match `shown` (what's on screen now) so the molecule doesn't spin when
 * switching modes or after an edit.
 */
export async function resolveLayout(
  molecule: Molecule,
  mode: DisplayMode,
  shown: Layout,
  chem: ConformerSource,
): Promise<Layout> {
  if (mode === "simple") {
    return layoutSimple(molecule);
  }
  const conformer = await chem.conformer(molecule);
  if (!conformer) {
    throw new NoConformerError();
  }
  return alignTo(conformer, shown);
}
