import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { MoleculeBuilder } from "../../src/core/builder";

const parse = vi.fn();
vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ parse, smiles: () => new Promise(() => {}) }),
  pubchemClient: () => ({ lookup: () => new Promise(() => {}) }),
}));

const { useLibraryStore } = await import("../../src/stores/library");
const { useMoleculeStore } = await import("../../src/stores/molecule");
const { useToastStore } = await import("../../src/stores/toast");
const { LIBRARY } = await import("../../src/library");
const ethanol = LIBRARY.find((e) => e.id === "ethanol")!;

describe("library store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    const b = new MoleculeBuilder("C");
    b.add(b.add(1), "O");
    parse.mockReset().mockResolvedValue(b.molecule);
  });

  it("loads an entry with hydrogens filled, replacing the molecule as one undo step", async () => {
    const molecule = useMoleculeStore();
    const library = useLibraryStore();
    molecule.reset(createMolecule("N"));
    library.open();

    await library.pick(ethanol);

    expect(parse).toHaveBeenCalledWith("CCO");
    expect(molecule.molecule.atoms).toHaveLength(9);
    expect(molecule.molecule.atoms.some((a) => a.id === 1)).toBe(false);
    expect(library.isOpen).toBe(false);
    expect(library.loadingId).toBeNull();

    molecule.undo();
    expect(molecule.molecule.atoms).toEqual([{ id: 1, element: "N" }]);
  });

  it("shows an error and keeps the molecule if loading fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    parse.mockRejectedValue(new Error("worker crashed"));
    const molecule = useMoleculeStore();
    const library = useLibraryStore();
    molecule.reset(createMolecule("N"));

    await library.pick(ethanol);

    expect(molecule.molecule.atoms).toHaveLength(1);
    expect(useToastStore().toast).toMatchObject({
      kind: "error",
      message: "Couldn't load Ethanol",
    });
  });
});
