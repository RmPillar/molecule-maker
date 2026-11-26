import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { DEMOS } from "../../src/dev/demos";

vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ smiles: () => new Promise(() => {}) }),
  pubchemClient: () => ({ lookup: () => new Promise(() => {}) }),
}));

const { useFileActions } = await import("../../src/ui/useFileActions");
const { useMoleculeStore } = await import("../../src/stores/molecule");
const { useSavedStore } = await import("../../src/stores/saved");

describe("useFileActions", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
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

  it("starts saving to My molecules without downloading", () => {
    localStorage.clear();
    const molecule = useMoleculeStore();
    molecule.reset(DEMOS.propan2ol!());
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click");

    useFileActions().saveToLibrary();

    // Asks for a name and description first, suggesting the molecule's name
    expect(click).not.toHaveBeenCalled();
    expect(useSavedStore().editor).toMatchObject({
      kind: "new",
      details: { name: "propan-2-ol", description: "" },
    });
    expect(useSavedStore().molecules).toEqual([]);
  });
});
