// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { condensedSmiles, molecularFormulaOf } from "../../src/core/condensed";

/** The same compound, whatever SMILES spelling */
const idCode = (smiles: string) => OCL.Molecule.fromSmiles(smiles).getIDCode();

describe("condensedSmiles", () => {
  it.each([
    ["CH3CH2CH3", "CCC"],
    ["CH3CH2OH", "CCO"],
    ["CH3OCH3", "COC"],
    ["CH3CHO", "CC=O"],
    ["HCHO", "C=O"],
    ["CH3COCH3", "CC(C)=O"],
    ["CH3COOH", "CC(=O)O"],
    ["CH3CO2H", "CC(=O)O"],
    ["HCOOH", "OC=O"],
    ["CH3COOCH2CH3", "CCOC(C)=O"],
    ["CH3CONH2", "CC(N)=O"],
    ["CH3CN", "CC#N"],
    ["HCN", "C#N"],
    ["NH2CH2COOH", "NCC(=O)O"],
    ["CH3CH(NH2)COOH", "CC(N)C(=O)O"],
    ["CH3CH(OH)CH3", "CC(C)O"],
    ["(CH3)2CHOH", "CC(C)O"],
    ["(CH3)3COH", "CC(C)(C)O"],
    ["(CH3)2CO", "CC(C)=O"],
    ["C(CH3)4", "CC(C)(C)C"],
    ["CH3(CH2)4CH3", "CCCCCC"],
    ["CH2=CHCH3", "C=CC"],
    ["CH2=CH-CH3", "C=CC"],
    ["(CH3)2C=CH2", "CC(C)=C"],
    ["HC≡CH", "C#C"],
    ["CH≡CCH3", "C#CC"],
    ["CH2=CHCN", "C=CC#N"],
    ["HOCH2CH2OH", "OCCO"],
    ["CCl4", "ClC(Cl)(Cl)Cl"],
    ["CHCl3", "ClC(Cl)Cl"],
    ["CH3Br", "CBr"],
    ["C6H5CH3", "Cc1ccccc1"],
    ["C6H5OH", "Oc1ccccc1"],
    ["PhCOOH", "OC(=O)c1ccccc1"],
    ["H2O", "O"],
    ["NH3", "N"],
    ["CH4", "C"],
    ["CO2", "O=C=O"],
    ["N2", "N#N"],
    ["CH₃CH₂OH", "CCO"],
    ["CH3 CH2 OH", "CCO"],
  ])("reads %s", (formula, expected) => {
    const smiles = condensedSmiles(formula);
    expect(smiles).not.toBeNull();
    expect(idCode(smiles!)).toBe(idCode(expected));
  });

  it.each([
    ["NH4+", "[NH4+]"],
    ["CH3COO-", "CC(=O)[O-]"],
    ["OH⁻", "[OH-]"],
    ["CO3 2-", "[O-]C([O-])=O"],
    ["CO3^2-", "[O-]C([O-])=O"],
    ["CO₃²⁻", "[O-]C([O-])=O"],
    ["NH₄⁺", "[NH4+]"],
    ["CH3COONa", "CC(=O)[O-].[Na+]"],
    ["NaCl", "[Na+].[Cl-]"],
    ["NaOH", "[Na+].[OH-]"],
  ])("reads the ion or salt %s", (formula, expected) => {
    const smiles = condensedSmiles(formula);
    expect(smiles).not.toBeNull();
    expect(idCode(smiles!)).toBe(idCode(expected));
  });

  it.each(["C3H8", "C2H6O", "C6H12O6", "C2H4", "C6H6", "C2H2", "CH4O"])(
    "doesn't read the molecular formula %s as a structure",
    (formula) => expect(condensedSmiles(formula)).toBeNull(),
  );

  it.each(["", "ethanol", "CH3(", "CH3)", "CH3=", "Xe", "Na", "CH3CH2CH2C"])(
    "rejects %j",
    (text) => expect(condensedSmiles(text)).toBeNull(),
  );

  it("gives up quickly on long formulas that don't work", () => {
    const start = performance.now();
    expect(condensedSmiles("CH3" + "CH2".repeat(30) + "C")).toBeNull();
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("molecularFormulaOf", () => {
  it.each([
    ["C3H8", "C3H8"],
    ["CH3CH2CH3", "C3H8"],
    ["CH3(CH2)4CH3", "C6H14"],
    ["(CH3)3COH", "C4H10O"],
    ["C6H5NO2", "C6H5NO2"],
    ["H2SO4", "H2O4S"],
    ["NaCl", "ClNa"],
    ["C₆H₁₂O₆", "C6H12O6"],
  ])("totals %s as %s", (text, formula) =>
    expect(molecularFormulaOf(text)).toBe(formula),
  );

  it("isn't a formula for a name", () => {
    expect(molecularFormulaOf("aspirin")).toBeNull();
  });
});
