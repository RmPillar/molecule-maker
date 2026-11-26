import { fileNameFor, serialise } from "../core/serialise";
import { useInfoStore } from "../stores/info";
import { useInteractionStore } from "../stores/interaction";
import { useMoleculeStore } from "../stores/molecule";
import { useSavedStore } from "../stores/saved";
import { useToastStore } from "../stores/toast";

/** New, save to My molecules, and download to a file (opening is in the library) */
export function useFileActions() {
  const molecule = useMoleculeStore();
  const interaction = useInteractionStore();
  const info = useInfoStore();
  const toast = useToastStore();
  const saved = useSavedStore();

  function newMolecule() {
    interaction.cancel();
    if (!molecule.isEmpty) {
      molecule.clear();
    }
  }

  /** Downloads the molecule as a .molecule.json file */
  function download() {
    if (molecule.isEmpty) {
      return;
    }
    const name = fileNameFor(info.name);
    const blob = new Blob([serialise(molecule.molecule, { name: info.name })], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    toast.show(`Downloaded ${name}`);
  }

  /** Asks for a name and description, then saves to My molecules */
  function saveToLibrary() {
    if (molecule.isEmpty) {
      return;
    }
    interaction.cancel();
    saved.startSaving(molecule.molecule, info.name);
  }

  return { newMolecule, download, saveToLibrary };
}
