import { describe, expect, it } from "vitest";
import {
  attachedHydrogens,
  createMolecule,
  EMPTY_MOLECULE,
  freeSlots,
  getAtom,
  neighbours,
  totalFreeSlots,
  usedSlots,
} from "../../src/core/molecule";
import { addAtom, fillHydrogens, setBondOrder } from "../../src/core/edits";
import { compoundKey } from "../../src/core/stereo";
import { Builder } from "./helpers";

describe("molecule queries", () => {
  it("starts a molecule with one atom", () => {
    const molecule = createMolecule("O");

    expect(molecule.atoms).toEqual([{ id: 1, element: "O" }]);
    expect(freeSlots(molecule, 1)).toBe(2);
  });

  it("counts bond orders against the slots", () => {
    const builder = new Builder("C");
    const c2 = builder.add(1, "C");
    builder.order(1, c2, 2);

    expect(usedSlots(builder.molecule, 1)).toBe(2);
    expect(freeSlots(builder.molecule, 1)).toBe(2);
  });

  it("finds neighbours and attached hydrogens", () => {
    const builder = new Builder("C");
    const o = builder.add(1, "O");
    const h1 = builder.add(1, "H");
    const h2 = builder.add(1, "H");

    expect(neighbours(builder.molecule, 1).sort()).toEqual([o, h1, h2].sort());
    expect(attachedHydrogens(builder.molecule, 1).sort()).toEqual(
      [h1, h2].sort(),
    );
    expect(attachedHydrogens(builder.molecule, o)).toEqual([]);
  });

  it("totals the empty slots", () => {
    const builder = new Builder("C");
    builder.add(1, "O"); // C: 3 free, O: 1 free

    expect(totalFreeSlots(builder.molecule)).toBe(4);
    expect(totalFreeSlots(EMPTY_MOLECULE)).toBe(0);
  });

  it("throws for unknown ids", () => {
    expect(() => getAtom(EMPTY_MOLECULE, 7)).toThrow("Unknown atom 7");
  });

  describe("compoundKey", () => {
    const ethanol = () => {
      const ethane = addAtom(createMolecule("C"), 1, "C").molecule;
      return addAtom(ethane, 2, "O").molecule;
    };

    it("ignores explicit hydrogens", () => {
      const bare = ethanol();
      const withOne = addAtom(bare, 1, "H").molecule;
      const filled = fillHydrogens(bare).molecule;

      expect(compoundKey(withOne)).toBe(compoundKey(bare));
      expect(compoundKey(filled)).toBe(compoundKey(bare));
    });

    it("changes with the heavy atoms and bonds", () => {
      const bare = ethanol();
      const chloro = addAtom(bare, 1, "Cl").molecule;
      const ethene = addAtom(createMolecule("C"), 1, "C").molecule;
      const double = setBondOrder(ethene, ethene.bonds[0]!.id, 2).molecule;

      expect(compoundKey(chloro)).not.toBe(compoundKey(bare));
      expect(compoundKey(double)).not.toBe(compoundKey(ethene));
    });

    it("treats hydrogen on its own as H2", () => {
      const single = createMolecule("H");
      const pair = addAtom(single, 1, "H").molecule;

      expect(compoundKey(pair)).toBe(compoundKey(single));
      expect(compoundKey(EMPTY_MOLECULE)).toBe("");
    });
  });
});
