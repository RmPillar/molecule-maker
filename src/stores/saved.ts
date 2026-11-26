import { defineStore } from "pinia";
import { shallowRef } from "vue";
import { formatFormula, molecularFormula } from "../core/formula";
import type { Molecule } from "../core/molecule";
import { renumber } from "../core/serialise";
import { readSaved, writeSaved, type SavedMolecule } from "../persistence";

/** Oldest entries drop off past this, so storage can't fill up */
export const MAX_SAVED = 100;

/** The same structure saved twice (ids aside) is one entry */
function structureKey(molecule: Molecule): string {
  const { atoms, bonds } = renumber(molecule, 1);
  return JSON.stringify({ atoms, bonds });
}

/** "My molecules": molecules the user has saved, kept in this browser */
export const useSavedStore = defineStore("saved", () => {
  const molecules = shallowRef<readonly SavedMolecule[]>(readSaved());

  function persist(next: readonly SavedMolecule[]) {
    molecules.value = next;
    return writeSaved(next);
  }

  /**
   * Adds a molecule to the top of the list (or moves an identical one
   * there). Returns false if it couldn't be stored.
   */
  function save(molecule: Molecule, name: string | null): boolean {
    const key = structureKey(molecule);
    const formula = formatFormula(molecularFormula(molecule));
    const entry: SavedMolecule = {
      id: crypto.randomUUID(),
      name: name ?? formula,
      formula,
      savedAt: Date.now(),
      molecule,
    };
    const rest = molecules.value.filter(
      (saved) => structureKey(saved.molecule) !== key,
    );
    return persist([entry, ...rest].slice(0, MAX_SAVED));
  }

  function remove(id: string) {
    persist(molecules.value.filter((saved) => saved.id !== id));
  }

  return { molecules, save, remove };
});
