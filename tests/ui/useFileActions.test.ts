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
const { useSessionStore } = await import("../../src/stores/session");

describe("useFileActions", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it("starts a new molecule as an undoable step", () => {
    const molecule = useMoleculeStore();
    molecule.reset(createMolecule("N"));
    // Unchanged since it was started, so there's nothing to save
    useSessionStore().track({ kind: "new" });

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

  it("asks before starting again when there are unsaved changes", () => {
    const molecule = useMoleculeStore();
    const session = useSessionStore();
    molecule.reset(createMolecule("N"));
    session.track({ kind: "new" });
    molecule.addAtom(1, "C");

    useFileActions().newMolecule();
    expect(session.asking).toBe(true);
    expect(molecule.isEmpty).toBe(false);

    useFileActions().startOver();
    expect(session.asking).toBe(false);
    expect(molecule.isEmpty).toBe(true);
    expect(session.origin).toEqual({ kind: "new" });
  });
});
