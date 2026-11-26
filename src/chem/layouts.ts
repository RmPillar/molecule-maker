import { alignFlat, alignTo } from "../core/layout/align";
import type { Layout } from "../core/layout/layout";
import { layoutSimple } from "../core/layout/simple";
import type { Molecule } from "../core/molecule";
import type { DisplayMode } from "../stores/display";

export interface ConformerSource {
  conformer(molecule: Molecule): Promise<Layout | null>;
  flat(molecule: Molecule): Promise<Layout | null>;
}

export class NoFlatLayoutError extends Error {
  constructor() {
    super("Couldn't lay out a stick drawing for this molecule");
  }
}

export class NoConformerError extends Error {
  constructor() {
    super("Couldn't calculate a realistic shape for this molecule");
  }
}

/**
 * Positions for `molecule` in the given mode. Realistic shapes are rotated
 * to match `shown` (what's on screen now) so the molecule doesn't spin when
 * switching modes or after an edit. Stick drawings stay in their plane: they're
 * turned to match only a flat `shown`, and otherwise come as OpenChemLib
 * lays them out.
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
  if (mode === "stick") {
    const flat = await chem.flat(molecule);
    if (!flat) {
      throw new NoFlatLayoutError();
    }
    return isFlat(shown) ? alignFlat(flat, shown) : flat;
  }
  const conformer = await chem.conformer(molecule);
  if (!conformer) {
    throw new NoConformerError();
  }
  return alignTo(conformer, shown);
}

/** Whether every position lies in the XY plane */
function isFlat(layout: Layout): boolean {
  return [...layout.values()].every((p) => Math.abs(p.z) < 1e-6);
}
