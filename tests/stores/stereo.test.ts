import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { flushPromises } from "@vue/test-utils";
import { MoleculeBuilder } from "../../src/core/builder";

const stereo = vi.fn();
vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ stereo }),
}));

const { useStereoStore } = await import("../../src/stores/stereo");
const { useMoleculeStore } = await import("../../src/stores/molecule");

/** Butan-2-ol: C1–C2(O3)–C4–C5, C2 the stereocentre */
function butanol() {
  const b = new MoleculeBuilder("C");
  const c2 = b.add(1);
  b.add(c2, "O");
  b.add(b.add(c2));
  return b;
}

describe("stereo store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    stereo.mockReset().mockResolvedValue({
      centres: [{ atomId: 2, label: null, ifCw: "S" }],
      bonds: [],
    });
  });

  it("knows the stereocentres once the analysis for this structure is in", async () => {
    const molecule = useMoleculeStore();
    molecule.reset(butanol().molecule);
    const store = useStereoStore();
    expect(store.centre(2)).toBeNull();

    await flushPromises();
    expect(store.centre(2)).toEqual({ atomId: 2, label: null, ifCw: "S" });
    expect(store.centre(1)).toBeNull();

    // A structural change makes it stale until the next analysis
    stereo.mockReturnValue(new Promise(() => {}));
    molecule.addAtom(1, "Cl");
    expect(store.centre(2)).toBeNull();
  });

  it("stores the shape that gives the chosen label, even with an explicit H", async () => {
    const molecule = useMoleculeStore();
    molecule.reset(butanol().molecule);
    const store = useStereoStore();
    await flushPromises();

    store.setCentre(2, "S");
    // "cw" with hydrogens as 0 gives S; with an implicit H that's stored as is
    expect(molecule.molecule.atoms.find((a) => a.id === 2)?.parity).toBe("cw");

    store.setCentre(2, null);
    expect(
      molecule.molecule.atoms.find((a) => a.id === 2)?.parity,
    ).toBeUndefined();

    // With the hydrogen explicit (and the analysis unchanged, since hydrogens
    // don't change the structure) the stored parity differs but means S
    molecule.fillHydrogens();
    await flushPromises();
    store.setCentre(2, "S");
    const explicit = molecule.molecule;
    // Setting it changes the structure, so wait for its analysis
    await flushPromises();
    store.setCentre(2, "R");
    expect(molecule.molecule.atoms.find((a) => a.id === 2)?.parity).not.toBe(
      explicit.atoms.find((a) => a.id === 2)?.parity,
    );
    molecule.undo();
    expect(molecule.molecule).toBe(explicit);
  });
});
