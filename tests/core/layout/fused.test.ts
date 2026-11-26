// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { moleculeFromSmiles } from "../../../src/chem/chemistry";
import { fillHydrogens } from "../../../src/core/edits";
import {
  bondLength,
  layoutSimple,
  MIN_CLEARANCE,
} from "../../../src/core/layout/simple";
import { distance } from "../../../src/core/layout/vec";
import { getAtom } from "../../../src/core/molecule";

beforeAll(() => {
  OCL.Resources.registerFromNodejs();
});

// Rings use their average side, so C–N bonds in a ring differ slightly from
// their own standard length; a stretched closing bond would be far off
const BOND_TOLERANCE = 0.1;

describe.each([
  ["naphthalene", "c1ccc2ccccc2c1"],
  ["tryptophan", "NC(Cc1c[nH]c2ccccc12)C(=O)O"],
  ["adenine", "Nc1ncnc2[nH]cnc12"],
  ["guanine", "Nc1nc2[nH]cnc2c(=O)[nH]1"],
  ["thymidine", "Cc1cn(C2CC(O)C(CO)O2)c(=O)[nH]c1=O"],
])("simple layout of %s (fused and linked rings)", (_, smiles) => {
  const molecule = fillHydrogens(moleculeFromSmiles(OCL, smiles)).molecule;
  const layout = layoutSimple(molecule);

  it("draws every bond close to its standard length", () => {
    for (const bond of molecule.bonds) {
      const expected = bondLength(
        getAtom(molecule, bond.a).element,
        getAtom(molecule, bond.b).element,
      );
      const actual = distance(layout.get(bond.a)!, layout.get(bond.b)!);
      expect(Math.abs(actual - expected), `${bond.a}–${bond.b}`).toBeLessThan(
        BOND_TOLERANCE,
      );
    }
  });

  it("keeps non-bonded atoms apart", () => {
    const bonded = new Set(
      molecule.bonds.flatMap((b) => [`${b.a}-${b.b}`, `${b.b}-${b.a}`]),
    );
    for (const a of molecule.atoms) {
      for (const b of molecule.atoms) {
        if (a.id < b.id && !bonded.has(`${a.id}-${b.id}`)) {
          const d = distance(layout.get(a.id)!, layout.get(b.id)!);
          expect(d, `${a.element}${a.id}–${b.element}${b.id}`).toBeGreaterThan(
            MIN_CLEARANCE * 0.95,
          );
        }
      }
    }
  });
});
