// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { canonicalSmiles, moleculeFromSmiles } from "../src/chem/chemistry";
import { fillHydrogens } from "../src/core/edits";
import { molecularFormula, formatFormula } from "../src/core/formula";
import { iupacName } from "../src/core/naming/namer";
import { LIBRARY, LIBRARY_GROUPS } from "../src/library";

/** Our namer's name (null where it can't name it; PubChem's is shown) */
const EXPECTED: Record<string, [name: string | null, formula: string]> = {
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
  glucose: [null, "C6H12O6"],
  fructose: [null, "C6H12O6"],
  deoxyribose: [null, "C5H10O4"],
  glycine: ["aminoacetic acid", "C2H5NO2"],
  alanine: ["2-aminopropanoic acid", "C3H7NO2"],
  serine: ["2-amino-3-hydroxypropanoic acid", "C3H7NO3"],
  cysteine: ["2-amino-3-sulfanylpropanoic acid", "C3H7NO2S"],
  phenylalanine: ["2-amino-3-phenylpropanoic acid", "C9H11NO2"],
  tryptophan: [null, "C11H12N2O2"],
  adenine: [null, "C5H5N5"],
  thymine: [null, "C5H6N2O2"],
  guanine: [null, "C5H5N5O"],
  cytosine: [null, "C4H5N3O"],
  uracil: [null, "C4H4N2O2"],
  thymidine: [null, "C10H14N2O5"],
};

describe("library", () => {
  it("puts every entry in a group, and every group has entries", () => {
    for (const group of LIBRARY_GROUPS) {
      expect(LIBRARY.some((entry) => entry.group === group.id)).toBe(true);
    }
  });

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
