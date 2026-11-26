import { defineStore } from "pinia";
import { ref, shallowRef } from "vue";
import { chemClient, pubchemClient } from "../chem/services";
import { condensedSmiles, molecularFormulaOf } from "../core/condensed";
import { fillHydrogens } from "../core/edits";
import type { ElementSymbol } from "../core/elements";
import { chargeSeparated } from "../core/hypervalent";
import type { AtomId, Molecule } from "../core/molecule";
import type { LibraryEntry } from "../library";
import type { Origin, SavedMolecule } from "../persistence";
import { pickMoleculeFile, readMoleculeFile } from "../ui/filePicker";
import { useInteractionStore } from "./interaction";
import { useMoleculeStore } from "./molecule";
import { useSessionStore } from "./session";
import { useToastStore } from "./toast";

/** What a molecule picked in the library is for */
/** A structure for typed text, and what to tell the user about it */
interface Typed {
  readonly smiles: string;
  /** PubChem's name for it, when found there */
  readonly title: string | null;
  readonly note: string | null;
}

/** The text as typed if it's a plain formula, each element once (H2SO4) */
function plainFormula(text: string): string | null {
  const parts = text.match(/[A-Z][a-z]?\d*/g) ?? [];
  const symbols = new Set(parts.map((part) => part.replace(/\d/g, "")));
  return parts.join("") === text && symbols.size === parts.length ? text : null;
}

/**
 * Works out what typed text means: a condensed structural formula
 * (CH3CH2OH) is read directly; otherwise PubChem gives the best-known
 * compound with that molecular formula (C3H8), or by that name (aspirin).
 * Null if nothing matches; throws if PubChem can't be reached.
 */
async function findTyped(text: string): Promise<Typed | null> {
  const smiles = condensedSmiles(text);
  if (smiles) {
    return { smiles, title: null, note: null };
  }
  const formula = molecularFormulaOf(text);
  if (formula) {
    try {
      const found = await pubchemClient().byFormula(formula);
      if (found) {
        return {
          smiles: found.smiles,
          title: found.title,
          note: `${found.title}: the best-known compound that is ${plainFormula(text) ?? formula}`,
        };
      }
    } catch (error) {
      // PubChem rejects formulas it can't read; the name search decides
      console.warn(error);
    }
  }
  const found = await pubchemClient().byName(text);
  return found
    ? { smiles: found.smiles, title: found.title, note: found.title }
    : null;
}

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
  const session = useSessionStore();

  const isOpen = ref(false);
  const purpose = shallowRef<LibraryPurpose>({ kind: "load" });
  /** Starter entry being converted, for a spinner on its card */
  const loadingId = ref<string | null>(null);
  /** A typed formula or name being looked up and built */
  const building = ref(false);

  /** Loads or attaches a pick; `from` is remembered when it's loaded */
  function use(picked: Molecule, from: Origin) {
    const current = purpose.value;
    close();
    if (current.kind === "attach") {
      interaction.startAttach(current.atomId, picked);
    } else {
      interaction.cancel();
      molecule.load(picked);
      session.track(from);
    }
  }

  /** A starter molecule, converted from SMILES with hydrogens filled */
  async function pick(entry: LibraryEntry) {
    loadingId.value = entry.id;
    try {
      const parsed = await chemClient().parse(entry.smiles);
      use(fillHydrogens(parsed).molecule, {
        kind: "starter",
        title: entry.title,
      });
    } catch (error) {
      console.warn(error);
      toast.show(`Couldn't load ${entry.title}`, "error");
    } finally {
      loadingId.value = null;
    }
  }

  /**
   * Builds a molecule from a typed formula or name (see `findTyped`), with
   * hydrogens filled. Resolves to whether it was built.
   */
  async function build(text: string): Promise<boolean> {
    const typed = text.trim();
    if (!typed || building.value) {
      return false;
    }
    building.value = true;
    try {
      let found: Typed | null;
      try {
        found = await findTyped(typed);
      } catch (error) {
        console.warn(error);
        toast.show(`Couldn't reach PubChem to look up “${typed}”`, "error");
        return false;
      }
      if (!found) {
        toast.show(`Couldn't find a molecule for “${typed}”`, "error");
        return false;
      }
      try {
        const parsed = chargeSeparated(await chemClient().parse(found.smiles));
        use(fillHydrogens(parsed).molecule, { kind: "new" });
      } catch (error) {
        console.warn(error);
        const name = found.title ?? typed;
        toast.show(
          `Couldn't build ${name}: it has atoms this app doesn't support`,
          "error",
        );
        return false;
      }
      if (found.note) {
        toast.show(found.note);
      }
      return true;
    } finally {
      building.value = false;
    }
  }

  function pickSaved(saved: SavedMolecule) {
    use(saved.molecule, { kind: "saved", id: saved.id });
  }

  /** Opens (or attaches) a saved .molecule.json file */
  async function openFile(file: File) {
    const result = await readMoleculeFile(file);
    if (!result.ok) {
      toast.show(`Couldn't open ${file.name}: ${result.error}`, "error");
      return;
    }
    const loading = purpose.value.kind === "load";
    use(result.molecule, { kind: "file", name: file.name });
    if (loading) {
      toast.show(`Opened ${file.name}`);
    }
  }

  /**
   * Adds an atom or ion on its own beside the molecule (one undo step), or
   * starts a molecule with it when there's nothing yet
   */
  function addSeparate(element: ElementSymbol, charge: number) {
    close();
    interaction.cancel();
    const starting = molecule.isEmpty;
    molecule.addSeparateAtom(element, charge);
    if (starting) {
      session.track({ kind: "new" });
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
    building,
    pick,
    build,
    pickSaved,
    openFile,
    pickFile,
    addSeparate,
    open,
    openForAttach,
    close,
  };
});
