import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { serialise } from "../../src/core/serialise";
import { DEMOS } from "../../src/dev/demos";

vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ smiles: () => new Promise(() => {}) }),
  pubchemClient: () => ({ lookup: () => new Promise(() => {}) }),
}));

const { useFileActions } = await import("../../src/ui/useFileActions");
const { useMoleculeStore } = await import("../../src/stores/molecule");
const { useToastStore } = await import("../../src/stores/toast");
const { useSavedStore } = await import("../../src/stores/saved");

describe("useFileActions", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it("opens a valid file as an undoable replacement", async () => {
    const molecule = useMoleculeStore();
    molecule.reset(createMolecule("N"));
    const file = new File(
      [serialise(DEMOS.propan2ol!())],
      "thing.molecule.json",
    );

    await useFileActions().openFile(file);

    expect(molecule.molecule.atoms).toHaveLength(
      DEMOS.propan2ol!().atoms.length,
    );
    expect(useToastStore().toast?.message).toBe("Opened thing.molecule.json");
    molecule.undo();
    expect(molecule.molecule.atoms).toHaveLength(1);
  });

  it("explains why a bad file can't be opened", async () => {
    const molecule = useMoleculeStore();
    molecule.reset(createMolecule("N"));

    await useFileActions().openFile(new File(["{}"], "notes.json"));

    expect(molecule.molecule.atoms).toHaveLength(1);
    expect(useToastStore().toast).toMatchObject({
      kind: "error",
      message: "Couldn't open notes.json: This isn't a Molecule Maker file.",
    });
  });

  it("starts a new molecule as an undoable step", () => {
    const molecule = useMoleculeStore();
    molecule.reset(createMolecule("N"));

    useFileActions().newMolecule();
    expect(molecule.isEmpty).toBe(true);

    molecule.undo();
    expect(molecule.isEmpty).toBe(false);
  });

  it("downloads the molecule named after itself", () => {
    const molecule = useMoleculeStore();
    molecule.reset(DEMOS.propan2ol!());
    const clicks: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push(this.download);
    });

    useFileActions().download();

    expect(clicks).toEqual(["propan-2-ol.molecule.json"]);
    // Downloading alone doesn't add to My molecules
    expect(useSavedStore().molecules).toEqual([]);
  });

  it("saves to My molecules without downloading", () => {
    localStorage.clear();
    const molecule = useMoleculeStore();
    molecule.reset(DEMOS.propan2ol!());
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click");

    useFileActions().saveToLibrary();

    expect(click).not.toHaveBeenCalled();
    expect(useSavedStore().molecules.map((entry) => entry.name)).toEqual([
      "propan-2-ol",
    ]);
    expect(useToastStore().toast?.message).toBe(
      "Saved propan-2-ol to My molecules",
    );
  });
});
