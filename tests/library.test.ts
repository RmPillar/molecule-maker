// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { canonicalSmiles, moleculeFromSmiles } from "../src/chem/chemistry";
import { fillHydrogens } from "../src/core/edits";
import { molecularFormula, formatFormula } from "../src/core/formula";
import { iupacName } from "../src/core/naming/namer";
import { LIBRARY } from "../src/library";

const EXPECTED: Record<string, [name: string, formula: string]> = {
  methane: ["methane", "CH4"],
  ethane: ["ethane", "C2H6"],
  propane: ["propane", "C3H8"],
  butane: ["butane", "C4H10"],
  isobutane: ["2-methylpropane", "C4H10"],
  ethene: ["ethene", "C2H4"],
  ethyne: ["ethyne", "C2H2"],
  ethanol: ["ethanol", "C2H6O"],
  methanal: ["formaldehyde", "CH2O"],
  propanone: ["propan-2-one", "C3H6O"],
  "ethanoic-acid": ["acetic acid", "C2H4O2"],
  methylamine: ["methanamine", "CH5N"],
  chloromethane: ["chloromethane", "CH3Cl"],
  cyclohexane: ["cyclohexane", "C6H12"],
  benzene: ["benzene", "C6H6"],
};

describe("library", () => {
  it("has unique ids", () => {
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
  });

  it.each(LIBRARY)("$title builds the right molecule", (entry) => {
    const molecule = fillHydrogens(
      moleculeFromSmiles(OCL, entry.smiles),
    ).molecule;
    const [name, formula] = EXPECTED[entry.id]!;

    expect(iupacName(molecule)).toBe(name);
    expect(formatFormula(molecularFormula(molecule))).toBe(formula);
    expect(canonicalSmiles(OCL, molecule)).toBe(
      OCL.Molecule.fromSmiles(entry.smiles).toIsomericSmiles(),
    );
  });
});
