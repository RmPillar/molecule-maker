import { defineStore } from "pinia";
import { shallowRef } from "vue";
import { formatFormula, molecularFormula } from "../core/formula";
import type { Molecule } from "../core/molecule";
import { structureKey } from "../core/serialise";
import { readSaved, writeSaved, type SavedMolecule } from "../persistence";

/** Oldest entries drop off past this, so storage can't fill up */
export const MAX_SAVED = 100;

/** Longest name and description the save dialog accepts */
export const MAX_NAME_LENGTH = 80;
export const MAX_DESCRIPTION_LENGTH = 500;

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
      /** Runs after a successful save (e.g. carrying on to a new molecule) */
      readonly then?: () => void;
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
   * formula. Returns the entry's id, or null if it couldn't be stored.
   */
  function save(
    molecule: Molecule,
    details: SavedDetails = { name: "", description: "" },
  ): string | null {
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
    return persist([entry, ...rest].slice(0, MAX_SAVED)) ? entry.id : null;
  }

  /**
   * Replaces a saved molecule's structure with `molecule`, keeping its name
   * and description, and moves it to the top. Returns false if it couldn't
   * be stored.
   */
  function overwrite(id: string, molecule: Molecule): boolean {
    const old = molecules.value.find((saved) => saved.id === id);
    if (!old) {
      return false;
    }
    const entry: SavedMolecule = {
      ...old,
      molecule,
      formula: formatFormula(molecularFormula(molecule)),
      savedAt: Date.now(),
    };
    // Any other entry with this structure is now a duplicate of this one
    const key = structureKey(molecule);
    const rest = molecules.value.filter(
      (saved) => saved.id !== id && structureKey(saved.molecule) !== key,
    );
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
  function startSaving(
    molecule: Molecule,
    name: string | null,
    { then }: { then?: () => void } = {},
  ) {
    const existing = find(molecule);
    editor.value = {
      kind: "new",
      molecule,
      existingId: existing?.id ?? null,
      then,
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

  /**
   * Saves what's in the dialog. `savedId` is the entry a new save went to
   * (null if it couldn't be stored, or when editing).
   */
  function submit(details: SavedDetails): {
    ok: boolean;
    savedId: string | null;
  } {
    const current = editor.value;
    editor.value = null;
    if (!current) {
      return { ok: true, savedId: null };
    }
    if (current.kind === "edit") {
      return { ok: update(current.id, details), savedId: null };
    }
    const savedId = save(current.molecule, details);
    if (savedId) {
      current.then?.();
    }
    return { ok: savedId !== null, savedId };
  }

  return {
    molecules,
    editor,
    save,
    overwrite,
    update,
    remove,
    startSaving,
    startEditing,
    submit,
    cancelEditing: () => (editor.value = null),
  };
});
