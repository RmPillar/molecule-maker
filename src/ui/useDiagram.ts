import { shallowRef, toValue, watch, type MaybeRefOrGetter } from "vue";
import type { StructureDiagram } from "../chem/chemistry";
import { chemClient } from "../chem/services";
import type { Molecule } from "../core/molecule";

/** What to draw: a molecule, or a starter's SMILES */
export type DiagramSource =
  { readonly molecule: Molecule } | { readonly smiles: string };

/**
 * A structure drawing for a library card, made by the chemistry worker (which
 * caches it). Null while it's being drawn, or if it couldn't be.
 */
export function useDiagram(source: MaybeRefOrGetter<DiagramSource>) {
  const diagram = shallowRef<StructureDiagram | null>(null);

  // Watch the SMILES string or molecule itself, not the wrapper object a
  // parent may rebuild on every render
  watch(
    () => {
      const current = toValue(source);
      return "smiles" in current ? current.smiles : current.molecule;
    },
    async (current, _, onCleanup) => {
      let stale = false;
      onCleanup(() => (stale = true));
      try {
        const chem = chemClient();
        const molecule =
          typeof current === "string" ? await chem.parse(current) : current;
        const drawn = await chem.diagram(molecule);
        if (!stale) {
          diagram.value = drawn;
        }
      } catch {
        // A card without a drawing still works; nothing to tell the user
        if (!stale) {
          diagram.value = null;
        }
      }
    },
    { immediate: true },
  );

  return diagram;
}
