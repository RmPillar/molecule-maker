import { defineStore } from "pinia";
import { shallowRef } from "vue";
import { formatFormula, molecularFormula } from "../core/formula";
import type { Molecule } from "../core/molecule";
import { renumber } from "../core/serialise";
import { readSaved, writeSaved, type SavedMolecule } from "../persistence";

/** Oldest entries drop off past this, so storage can't fill up */
export const MAX_SAVED = 100;

/** Longest name and description the save dialog accepts */
export const MAX_NAME_LENGTH = 80;
export const MAX_DESCRIPTION_LENGTH = 500;

/** The same structure saved twice (ids aside) is one entry */
function structureKey(molecule: Molecule): string {
  const { atoms, bonds } = renumber(molecule, 1);
  return JSON.stringify({ atoms, bonds });
}

export interface SavedDetails {
  readonly name: string;
  readonly description: string;
}

/** What the save dialog is doing, if it's open */
export type SaveEditor =
  | {
      readonly kind: "new";
      readonly molecule: Molecule;
      /** Filled in to start with */
      readonly details: SavedDetails;
      /** Set when this structure is already saved: saving updates it */
      readonly existingId: string | null;
    }
  | {
      readonly kind: "edit";
      readonly id: string;
      readonly details: SavedDetails;
    };

/** "My molecules": molecules the user has saved, kept in this browser */
export const useSavedStore = defineStore("saved", () => {
  const molecules = shallowRef<readonly SavedMolecule[]>(readSaved());
  const editor = shallowRef<SaveEditor | null>(null);

  function persist(next: readonly SavedMolecule[]) {
    molecules.value = next;
    return writeSaved(next);
  }

  const find = (molecule: Molecule) => {
    const key = structureKey(molecule);
    return molecules.value.find(
      (saved) => structureKey(saved.molecule) === key,
    );
  };

  const tidy = ({ name, description }: SavedDetails): SavedDetails => ({
    name: name.trim().slice(0, MAX_NAME_LENGTH),
    description: description.trim().slice(0, MAX_DESCRIPTION_LENGTH),
  });

  /**
   * Adds a molecule to the top of the list. The same structure saved again
   * replaces its old entry (keeping its id). An empty name falls back to the
   * formula. Returns false if it couldn't be stored.
   */
  function save(
    molecule: Molecule,
    details: SavedDetails = { name: "", description: "" },
  ): boolean {
    const formula = formatFormula(molecularFormula(molecule));
    const existing = find(molecule);
    const { name, description } = tidy(details);
    const entry: SavedMolecule = {
      id: existing?.id ?? crypto.randomUUID(),
      name: name || formula,
      description,
      formula,
      savedAt: Date.now(),
      molecule,
    };
    const rest = molecules.value.filter((saved) => saved !== existing);
    return persist([entry, ...rest].slice(0, MAX_SAVED));
  }

  /** Changes a saved molecule's name and description */
  function update(id: string, details: SavedDetails): boolean {
    const { name, description } = tidy(details);
    return persist(
      molecules.value.map((saved) =>
        saved.id === id
          ? { ...saved, name: name || saved.formula, description }
          : saved,
      ),
    );
  }

  function remove(id: string) {
    persist(molecules.value.filter((saved) => saved.id !== id));
  }

  /** Opens the save dialog for a molecule, suggesting `name` */
  function startSaving(molecule: Molecule, name: string | null) {
    const existing = find(molecule);
    editor.value = {
      kind: "new",
      molecule,
      existingId: existing?.id ?? null,
      details: existing
        ? { name: existing.name, description: existing.description }
        : {
            name: name ?? formatFormula(molecularFormula(molecule)),
            description: "",
          },
    };
  }

  /** Opens the save dialog to rename or re-describe a saved molecule */
  function startEditing(id: string) {
    const saved = molecules.value.find((entry) => entry.id === id);
    if (saved) {
      editor.value = {
        kind: "edit",
        id,
        details: { name: saved.name, description: saved.description },
      };
    }
  }

  /** Saves what's in the dialog; returns false if it couldn't be stored */
  function submit(details: SavedDetails): boolean {
    const current = editor.value;
    editor.value = null;
    if (!current) {
      return true;
    }
    return current.kind === "new"
      ? save(current.molecule, details)
      : update(current.id, details);
  }

  return {
    molecules,
    editor,
    save,
    update,
    remove,
    startSaving,
    startEditing,
    submit,
    cancelEditing: () => (editor.value = null),
  };
});
