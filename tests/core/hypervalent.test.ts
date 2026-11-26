// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { moleculeFromSmiles } from "../../src/chem/chemistry";
import { chargeSeparated } from "../../src/core/hypervalent";
import { freeSlots, netCharge } from "../../src/core/molecule";

const charges = (smiles: string) => {
  const molecule = chargeSeparated(moleculeFromSmiles(OCL, smiles));
  return {
    molecule,
    charged: molecule.atoms
      .filter((a) => a.charge)
      .map((a) => `${a.element}${a.charge}`)
      .sort(),
  };
};

describe("chargeSeparated", () => {
  it("turns DMSO's S=O into S⁺–O⁻", () => {
    const { molecule, charged } = charges("CS(C)=O");
    expect(charged).toEqual(["O-1", "S1"]);
    expect(molecule.bonds.every((b) => b.order === 1)).toBe(true);
  });

  it("turns sulfuric acid into S²⁺ with two O⁻", () => {
    const { molecule, charged } = charges("OS(=O)(=O)O");
    expect(charged).toEqual(["O-1", "O-1", "S2"]);
    expect(netCharge(molecule)).toBe(0);
    expect(molecule.atoms.every((a) => freeSlots(molecule, a.id) >= 0)).toBe(
      true,
    );
  });

  it("turns phosphoric acid's P=O into P⁺–O⁻", () => {
    expect(charges("OP(=O)(O)O").charged).toEqual(["O-1", "P1"]);
  });

  it("leaves ordinary molecules alone", () => {
    const molecule = moleculeFromSmiles(OCL, "CC(=O)O");
    expect(chargeSeparated(molecule)).toBe(molecule);
  });

  it("throws for an atom it can't fix", () => {
    expect(() =>
      chargeSeparated(moleculeFromSmiles(OCL, "FS(F)(F)(F)(F)F")),
    ).toThrow("Too many bonds on S");
  });
});
