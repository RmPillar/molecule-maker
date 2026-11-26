import { defineStore } from "pinia";
import { ref, shallowRef } from "vue";
import { chemClient } from "../chem/services";
import { fillHydrogens } from "../core/edits";
import type { AtomId, Molecule } from "../core/molecule";
import type { LibraryEntry } from "../library";
import type { SavedMolecule } from "../persistence";
import { pickMoleculeFile, readMoleculeFile } from "../ui/filePicker";
import { useInteractionStore } from "./interaction";
import { useMoleculeStore } from "./molecule";
import { useToastStore } from "./toast";

/** What a molecule picked in the library is for */
export type LibraryPurpose =
  | { readonly kind: "load" }
  | { readonly kind: "attach"; readonly atomId: AtomId };

/**
 * The library dialog, which is also how molecules are opened: My molecules,
 * the starter molecules, or a file. A pick either replaces the molecule or
 * is attached to an atom.
 */
export const useLibraryStore = defineStore("library", () => {
  const molecule = useMoleculeStore();
  const interaction = useInteractionStore();
  const toast = useToastStore();

  const isOpen = ref(false);
  const purpose = shallowRef<LibraryPurpose>({ kind: "load" });
  /** Starter entry being converted, for a spinner on its card */
  const loadingId = ref<string | null>(null);

  function use(picked: Molecule) {
    const current = purpose.value;
    close();
    if (current.kind === "attach") {
      interaction.startAttach(current.atomId, picked);
    } else {
      interaction.cancel();
      molecule.load(picked);
    }
  }

  /** A starter molecule, converted from SMILES with hydrogens filled */
  async function pick(entry: LibraryEntry) {
    loadingId.value = entry.id;
    try {
      const parsed = await chemClient().parse(entry.smiles);
      use(fillHydrogens(parsed).molecule);
    } catch (error) {
      console.warn(error);
      toast.show(`Couldn't load ${entry.title}`, "error");
    } finally {
      loadingId.value = null;
    }
  }

  function pickSaved(saved: SavedMolecule) {
    use(saved.molecule);
  }

  /** Opens (or attaches) a saved .molecule.json file */
  async function openFile(file: File) {
    const result = await readMoleculeFile(file);
    if (!result.ok) {
      toast.show(`Couldn't open ${file.name}: ${result.error}`, "error");
      return;
    }
    const loading = purpose.value.kind === "load";
    use(result.molecule);
    if (loading) {
      toast.show(`Opened ${file.name}`);
    }
  }

  /** Shows the browser's file picker */
  function pickFile() {
    pickMoleculeFile((file) => void openFile(file));
  }

  /** Closes the dialog; the next pick (e.g. from the start screen) loads */
  function close() {
    isOpen.value = false;
    purpose.value = { kind: "load" };
  }

  function open() {
    purpose.value = { kind: "load" };
    isOpen.value = true;
  }

  /** Opens the library to pick a molecule to bond onto `atomId` */
  function openForAttach(atomId: AtomId) {
    interaction.cancel();
    purpose.value = { kind: "attach", atomId };
    isOpen.value = true;
  }

  return {
    isOpen,
    purpose,
    loadingId,
    pick,
    pickSaved,
    openFile,
    pickFile,
    open,
    openForAttach,
    close,
  };
});
