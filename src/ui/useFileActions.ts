import { fileNameFor, serialise } from "../core/serialise";
import { useInfoStore } from "../stores/info";
import { useInteractionStore } from "../stores/interaction";
import { useMoleculeStore } from "../stores/molecule";
import { useSavedStore } from "../stores/saved";
import { useToastStore } from "../stores/toast";
import { pickMoleculeFile, readMoleculeFile } from "./filePicker";

/** New, save (to a file and My molecules), and open a file */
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

  function save() {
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

    if (saved.save(molecule.molecule, info.name)) {
      toast.show(`Saved ${name} and added it to My molecules`);
    } else {
      toast.show(`Saved ${name}, but couldn't add it to My molecules`, "error");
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

  return { newMolecule, save, openFile, pickFile };
}
