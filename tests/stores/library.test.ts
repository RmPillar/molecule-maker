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
const { useInteractionStore } = await import("../../src/stores/interaction");
const { serialise } = await import("../../src/core/serialise");
const { DEMOS } = await import("../../src/dev/demos");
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

  it("opens a valid file as an undoable replacement", async () => {
    const molecule = useMoleculeStore();
    molecule.reset(createMolecule("N"));
    const file = new File(
      [serialise(DEMOS.propan2ol!())],
      "thing.molecule.json",
    );

    await useLibraryStore().openFile(file);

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

    await useLibraryStore().openFile(new File(["{}"], "notes.json"));

    expect(molecule.molecule.atoms).toHaveLength(1);
    expect(useToastStore().toast).toMatchObject({
      kind: "error",
      message: "Couldn't open notes.json: This isn't a Molecule Maker file.",
    });
  });

  it("attaches an opened file when opened for attaching", async () => {
    const molecule = useMoleculeStore();
    molecule.reset(createMolecule("C"));
    const library = useLibraryStore();
    library.openForAttach(1);

    await library.openFile(
      new File([serialise(DEMOS.propan2ol!())], "thing.molecule.json"),
    );

    expect(library.isOpen).toBe(false);
    expect(useInteractionStore().state.kind).toBe("attach");
    expect(molecule.molecule.atoms).toHaveLength(1);
  });

  it("adds a separate ion beside the molecule as one undo step", () => {
    const molecule = useMoleculeStore();
    const library = useLibraryStore();
    molecule.reset(createMolecule("Cl"));
    library.open();

    library.addSeparate("Na", 1);

    expect(library.isOpen).toBe(false);
    expect(molecule.molecule.atoms).toEqual([
      { id: 1, element: "Cl" },
      { id: 2, element: "Na", charge: 1 },
    ]);
    molecule.undo();
    expect(molecule.molecule.atoms).toHaveLength(1);
  });
});
