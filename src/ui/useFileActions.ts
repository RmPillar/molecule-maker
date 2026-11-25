import { fileNameFor, parseMoleculeFile, serialise } from "../core/serialise";
import { useInfoStore } from "../stores/info";
import { useInteractionStore } from "../stores/interaction";
import { useMoleculeStore } from "../stores/molecule";
import { useToastStore } from "../stores/toast";

/** New, save to a file, and open a file */
export function useFileActions() {
  const molecule = useMoleculeStore();
  const interaction = useInteractionStore();
  const info = useInfoStore();
  const toast = useToastStore();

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
    toast.show(`Saved ${name}`);
  }

  async function openFile(file: File) {
    const result = parseMoleculeFile(await file.text());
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
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (file) {
        void openFile(file);
      }
    });
    input.click();
  }

  return { newMolecule, save, openFile, pickFile };
}
