import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { renumber } from "../../src/core/serialise";
import { readSaved } from "../../src/persistence";
import { MAX_SAVED, useSavedStore } from "../../src/stores/saved";
import { Builder } from "../core/helpers";

describe("saved store", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it("adds to the top, named by the formula when there's no name", () => {
    const saved = useSavedStore();
    saved.save(createMolecule("C"), "methane");
    saved.save(createMolecule("O"), null);

    expect(saved.molecules.map((entry) => entry.name)).toEqual([
      "H2O",
      "methane",
    ]);
    expect(saved.molecules[1]!.formula).toBe("CH4");
    // Written through to storage
    expect(readSaved().map((entry) => entry.name)).toEqual(["H2O", "methane"]);
  });

  it("moves the same structure to the top instead of adding it twice", () => {
    const saved = useSavedStore();
    const ethanol = new Builder("C");
    ethanol.add(ethanol.add(1), "O");
    saved.save(ethanol.molecule, "ethanol");
    saved.save(createMolecule("N"), null);
    saved.save(renumber(ethanol.molecule, 50), "ethanol");

    expect(saved.molecules.map((entry) => entry.name)).toEqual([
      "ethanol",
      "H3N",
    ]);
  });

  it("removes an entry, and keeps at most MAX_SAVED", () => {
    const saved = useSavedStore();
    // Chains of different lengths, so none are duplicates
    for (let length = 0; length <= MAX_SAVED; length++) {
      const chain = new Builder("C");
      chain.chain(1, length);
      saved.save(chain.molecule, null);
    }
    expect(saved.molecules).toHaveLength(MAX_SAVED);

    saved.remove(saved.molecules[0]!.id);
    expect(saved.molecules).toHaveLength(MAX_SAVED - 1);
  });
});
