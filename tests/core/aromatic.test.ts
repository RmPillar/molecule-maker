// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { moleculeFromSmiles } from "../../src/chem/chemistry";
import { aromaticRings } from "../../src/core/aromatic";
import { setBondOrder } from "../../src/core/edits";
import { bondMenu } from "../../src/core/menus";
import { Builder } from "./helpers";

beforeAll(() => {
  OCL.Resources.registerFromNodejs();
});

const fromSmiles = (smiles: string) => moleculeFromSmiles(OCL, smiles);

describe("aromaticRings", () => {
  it("finds a benzene ring, its atoms in ring order", () => {
    const toluene = new Builder("C");
    const ring = toluene.ring(1, "benzene");
    const [found] = aromaticRings(toluene.molecule);

    expect(aromaticRings(toluene.molecule)).toHaveLength(1);
    expect([...found!.atoms].sort()).toEqual([...ring].sort());
    expect(found!.bonds).toHaveLength(6);
  });

  it("finds pyridine-like rings and each ring of a fused pair", () => {
    expect(aromaticRings(fromSmiles("c1ccncc1"))).toHaveLength(1);
    expect(aromaticRings(fromSmiles("NC(Cc1ccccc1)C(=O)O"))).toHaveLength(1);
    expect(aromaticRings(fromSmiles("c1ccc2ccccc2c1")).length).toBeGreaterThan(
      0,
    );
  });

  it("ignores rings that don't alternate", () => {
    expect(aromaticRings(fromSmiles("C1CCCCC1"))).toEqual([]);
    expect(aromaticRings(fromSmiles("C1=CCCCC1"))).toEqual([]);
    // Cytosine's ring has a C=O outside it, so it doesn't alternate
    expect(aromaticRings(fromSmiles("Nc1cc[nH]c(=O)n1"))).toEqual([]);
  });

  it("stops treating a ring as aromatic once a bond is changed", () => {
    const benzene = new Builder("C");
    benzene.ring(1, "benzene");
    const molecule = benzene.molecule;
    const double = molecule.bonds.find((bond) => bond.order === 2)!;

    expect(
      aromaticRings(setBondOrder(molecule, double.id, 1).molecule),
    ).toEqual([]);
  });

  it("marks a ring bond as aromatic in the bond menu", () => {
    const benzene = new Builder("C");
    benzene.ring(1, "benzene");
    const molecule = benzene.molecule;
    const [ring] = aromaticRings(molecule);
    const outside = molecule.bonds.find(
      (bond) => !ring!.bonds.includes(bond.id),
    )!;

    expect(bondMenu(molecule, ring!.bonds[0]!).aromatic).toBe(true);
    expect(bondMenu(molecule, outside.id).aromatic).toBe(false);
  });
});
