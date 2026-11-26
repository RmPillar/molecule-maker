import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { Builder } from "../core/helpers";

const lookup = vi.fn();
vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ smiles: async () => "CC(=O)OC" }),
  pubchemClient: () => ({ lookup }),
}));

const { useInfoStore } = await import("../../src/stores/info");
const { useLookupStore } = await import("../../src/stores/lookup");
const { useMoleculeStore } = await import("../../src/stores/molecule");
const { useSavedStore } = await import("../../src/stores/saved");

describe("info store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("follows the molecule as it's edited", () => {
    const molecule = useMoleculeStore();
    const info = useInfoStore();
    molecule.start("C");

    expect(info.name).toBe("methane");
    expect(info.emptySlots).toBe(4);

    molecule.addAtom(1, "O");
    expect(info.name).toBe("methanol");
    expect(info.formula.map((p) => p.symbol + p.count)).toEqual([
      "C1",
      "H4",
      "O1",
    ]);
    expect(info.mass).toBeCloseTo(32.04, 2);
  });

  it("has no name for structures outside the namer's scope", () => {
    const molecule = useMoleculeStore();
    const info = useInfoStore();
    const b = new Builder("C");
    const c2 = b.add(1);
    const o = b.add(c2, "O");
    b.add(o); // ether oxygen…
    b.order(c2, b.add(c2, "O"), 2); // …next to C=O: an ester
    molecule.reset(b.molecule);

    expect(info.name).toBeNull();
    expect(info.formula.length).toBeGreaterThan(0);
  });

  it("falls back to PubChem's IUPAC name when ours isn't available", () => {
    const molecule = useMoleculeStore();
    const info = useInfoStore();
    const lookupStore = useLookupStore();
    const b = new Builder("C");
    const c2 = b.add(1);
    b.add(b.add(c2, "O"));
    b.order(c2, b.add(c2, "O"), 2);
    molecule.reset(b.molecule);

    lookupStore.state = {
      status: "found",
      compound: {
        cid: 6584,
        title: "Methyl acetate",
        iupacName: "methyl acetate",
        description: null,
        pageUrl: "",
      },
    };

    expect(info.name).toBe("methyl acetate");
    expect(info.nameFromPubChem).toBe(true);
  });

  it("prefers our systematic name over PubChem's", () => {
    const molecule = useMoleculeStore();
    const info = useInfoStore();
    const lookupStore = useLookupStore();
    molecule.reset(new Builder("C").molecule);
    lookupStore.state = {
      status: "found",
      compound: {
        cid: 297,
        title: "Methane",
        iupacName: "methane",
        description: null,
        pageUrl: "",
      },
    };

    expect(info.name).toBe("methane");
    expect(info.nameFromPubChem).toBe(false);
  });

  it("leads with PubChem's common name when it differs from the IUPAC one", () => {
    const molecule = useMoleculeStore();
    const info = useInfoStore();
    const lookupStore = useLookupStore();
    molecule.reset(new Builder("C").molecule);
    const compound = {
      cid: 297,
      title: "Methane",
      iupacName: "methane",
      description: null,
      pageUrl: "",
    };

    lookupStore.state = { status: "found", compound };
    expect(info.displayName).toBeNull();

    lookupStore.state = {
      status: "found",
      compound: { ...compound, title: "Marsh gas" },
    };
    expect(info.displayName).toBe("Marsh gas");
    expect(info.name).toBe("methane");

    lookupStore.state = {
      status: "found",
      compound: { ...compound, title: "CID 297" },
    };
    expect(info.displayName).toBeNull();
  });

  it("prefers the name the user saved this structure as", () => {
    const molecule = useMoleculeStore();
    const info = useInfoStore();
    const saved = useSavedStore();
    const lookupStore = useLookupStore();
    molecule.start("C");
    lookupStore.state = {
      status: "found",
      compound: {
        cid: 297,
        title: "Marsh gas",
        iupacName: "methane",
        description: null,
        pageUrl: "",
      },
    };

    // Saved without a name: the stored formula isn't a chosen name
    saved.save(molecule.molecule);
    expect(info.displayName).toBe("Marsh gas");

    saved.save(molecule.molecule, { name: "My gas", description: "" });
    expect(info.displayName).toBe("My gas");

    // Only while the structure still matches
    molecule.addAtom(1, "O");
    lookupStore.state = { status: "loading" };
    expect(info.displayName).toBeNull();
    expect(info.name).toBe("methanol");
  });
});
