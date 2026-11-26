import { fileNameFor, serialise } from "../core/serialise";
import { useInfoStore } from "../stores/info";
import { useInteractionStore } from "../stores/interaction";
import { useMoleculeStore } from "../stores/molecule";
import { useSavedStore } from "../stores/saved";
import { useToastStore } from "../stores/toast";
import { pickMoleculeFile, readMoleculeFile } from "./filePicker";

/** New, save to My molecules, download to a file, and open a file */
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

  /** Saves the molecule to My molecules (kept in this browser) */
  function saveToLibrary() {
    if (molecule.isEmpty) {
      return;
    }
    const name = info.name ?? "the molecule";
    if (saved.save(molecule.molecule, info.name)) {
      toast.show(`Saved ${name} to My molecules`);
    } else {
      toast.show(`Couldn't save ${name} to My molecules`, "error");
    }
  }

  async function openFile(file: File) {
    const result = await readMoleculeFile(file);
    if (!result.ok) {
      toast.show(`Couldn't open ${file.name}: ${result.error}`, "error");
      return;
    }
    interaction.cancel();
    molecule.load(result.molecule);
    toast.show(`Opened ${file.name}`);
  }

  /** Shows the browser's file picker and opens the chosen file */
  function pickFile() {
    pickMoleculeFile((file) => void openFile(file));
  }

  return { newMolecule, download, saveToLibrary, openFile, pickFile };
}
