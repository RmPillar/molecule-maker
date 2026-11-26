import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { MoleculeBuilder } from "../../src/core/builder";

const parse = vi.fn();
const byFormula = vi.fn();
const byName = vi.fn();
vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ parse, smiles: () => new Promise(() => {}) }),
  pubchemClient: () => ({
    lookup: () => new Promise(() => {}),
    byFormula,
    byName,
  }),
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

  describe("building from typed text", () => {
    beforeEach(() => {
      byFormula.mockReset().mockResolvedValue(null);
      byName.mockReset().mockResolvedValue(null);
    });

    it("reads a condensed formula without asking PubChem", async () => {
      const molecule = useMoleculeStore();
      const library = useLibraryStore();
      molecule.reset(createMolecule("N"));

      expect(await library.build(" CH3OH ")).toBe(true);

      expect(parse).toHaveBeenCalledWith("[CH3][OH]");
      expect(byFormula).not.toHaveBeenCalled();
      expect(byName).not.toHaveBeenCalled();
      // The mocked parse gives ethanol's skeleton, filled with hydrogens
      expect(molecule.molecule.atoms).toHaveLength(9);
      expect(library.building).toBe(false);
      molecule.undo();
      expect(molecule.molecule.atoms).toEqual([{ id: 1, element: "N" }]);
    });

    it("builds the best-known compound for a molecular formula", async () => {
      byFormula.mockResolvedValue({
        cid: 887,
        title: "Methanol",
        smiles: "CO",
      });

      expect(await useLibraryStore().build("CH4O")).toBe(true);

      expect(byFormula).toHaveBeenCalledWith("CH4O");
      expect(parse).toHaveBeenCalledWith("CO");
      expect(useToastStore().toast?.message).toBe(
        "Methanol: the best-known compound that is CH4O",
      );
    });

    it("echoes a plain formula as typed, otherwise in Hill order", async () => {
      byFormula.mockResolvedValue({
        cid: 1118,
        title: "Sulfuric Acid",
        smiles: "OS(=O)(=O)O",
      });
      await useLibraryStore().build("H2SO4");
      expect(byFormula).toHaveBeenCalledWith("H2O4S");
      expect(useToastStore().toast?.message).toBe(
        "Sulfuric Acid: the best-known compound that is H2SO4",
      );

      await useLibraryStore().build("(CH3)2SO");
      expect(useToastStore().toast?.message).toContain("that is C2H6OS");
    });

    it("falls back to a name search", async () => {
      byName.mockResolvedValue({ cid: 887, title: "Methanol", smiles: "CO" });

      expect(await useLibraryStore().build("methanol")).toBe(true);

      expect(byName).toHaveBeenCalledWith("methanol");
      expect(parse).toHaveBeenCalledWith("CO");
    });

    it("says when nothing matches and keeps the molecule", async () => {
      const molecule = useMoleculeStore();
      molecule.reset(createMolecule("N"));

      expect(await useLibraryStore().build("xyzzy")).toBe(false);

      expect(molecule.molecule.atoms).toHaveLength(1);
      expect(useToastStore().toast).toMatchObject({
        kind: "error",
        message: "Couldn't find a molecule for “xyzzy”",
      });
    });

    it("says when PubChem can't be reached", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      byName.mockRejectedValue(new Error("offline"));

      expect(await useLibraryStore().build("xyzzy")).toBe(false);

      expect(useToastStore().toast).toMatchObject({
        kind: "error",
        message: "Couldn't reach PubChem to look up “xyzzy”",
      });
    });

    it("attaches the built molecule when picking one to attach", async () => {
      const molecule = useMoleculeStore();
      const library = useLibraryStore();
      molecule.reset(createMolecule("C"));
      library.openForAttach(1);

      await library.build("CH3OH");

      expect(useInteractionStore().state.kind).toBe("attach");
      expect(molecule.molecule.atoms).toHaveLength(1);
    });
  });
});
