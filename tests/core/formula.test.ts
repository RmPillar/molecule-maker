import { describe, expect, it } from "vitest";
import {
  formatFormula,
  molarMass,
  molecularFormula,
} from "../../src/core/formula";
import { createMolecule, EMPTY_MOLECULE } from "../../src/core/molecule";
import { DEMOS } from "../../src/dev/demos";
import { Builder } from "./helpers";

const formula = (m: Parameters<typeof molecularFormula>[0]) =>
  formatFormula(molecularFormula(m));

describe("molecularFormula", () => {
  it("uses Hill order and counts empty slots as hydrogens", () => {
    const b = new Builder("C");
    b.add(b.add(1), "O"); // ethanol skeleton, no H atoms

    expect(formula(b.molecule)).toBe("C2H6O");
    expect(formula(b.fill().molecule)).toBe("C2H6O");
  });

  it("orders other elements alphabetically after C and H", () => {
    expect(formula(DEMOS.haloalkane!())).toBe("C3H4BrClFI");
  });

  it("orders everything alphabetically without carbon", () => {
    expect(formula(createMolecule("O"))).toBe("H2O");
    expect(formula(createMolecule("N"))).toBe("H3N");
  });

  it("is empty for an empty molecule", () => {
    expect(formula(EMPTY_MOLECULE)).toBe("");
  });
});

describe("molarMass", () => {
  it("sums standard atomic weights", () => {
    const b = new Builder("C");
    b.add(b.add(1), "O");

    expect(molarMass(b.molecule)).toBeCloseTo(46.07, 2);
    expect(molarMass(createMolecule("C"))).toBeCloseTo(16.04, 2);
  });
});
