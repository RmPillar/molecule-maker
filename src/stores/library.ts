import { defineStore } from "pinia";
import { ref } from "vue";
import { chemClient } from "../chem/services";
import { fillHydrogens } from "../core/edits";
import type { LibraryEntry } from "../library";
import { useInteractionStore } from "./interaction";
import { useMoleculeStore } from "./molecule";
import { useToastStore } from "./toast";

/** The starter-molecule library: the dialog's state and loading entries */
export const useLibraryStore = defineStore("library", () => {
  const molecule = useMoleculeStore();
  const interaction = useInteractionStore();
  const toast = useToastStore();

  const isOpen = ref(false);
  /** Entry being converted, for a spinner on its card */
  const loadingId = ref<string | null>(null);

  async function pick(entry: LibraryEntry) {
    loadingId.value = entry.id;
    try {
      const parsed = await chemClient().parse(entry.smiles);
      interaction.cancel();
      molecule.load(fillHydrogens(parsed).molecule);
      isOpen.value = false;
    } catch (error) {
      console.warn(error);
      toast.show(`Couldn't load ${entry.title}`, "error");
    } finally {
      loadingId.value = null;
    }
  }

  return {
    isOpen,
    loadingId,
    pick,
    open: () => (isOpen.value = true),
    close: () => (isOpen.value = false),
  };
});
