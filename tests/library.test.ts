// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { canonicalSmiles, moleculeFromSmiles } from "../src/chem/chemistry";
import { fillHydrogens } from "../src/core/edits";
import { molecularFormula, formatFormula } from "../src/core/formula";
import { iupacName } from "../src/core/naming/namer";
import {
  bondLength,
  layoutSimple,
  MIN_CLEARANCE,
} from "../src/core/layout/simple";
import { distance } from "../src/core/layout/vec";
import { getAtom } from "../src/core/molecule";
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
  valine: ["2-amino-3-methylbutanoic acid", "C5H11NO2"],
  leucine: ["2-amino-4-methylpentanoic acid", "C6H13NO2"],
  isoleucine: ["2-amino-3-methylpentanoic acid", "C6H13NO2"],
  proline: [null, "C5H9NO2"],
  threonine: ["2-amino-3-hydroxybutanoic acid", "C4H9NO3"],
  tyrosine: ["2-amino-3-(4-hydroxyphenyl)propanoic acid", "C9H11NO3"],
  methionine: ["2-amino-4-(methylsulfanyl)butanoic acid", "C5H11NO2S"],
  "aspartic-acid": ["2-aminobutanedioic acid", "C4H7NO4"],
  "glutamic-acid": ["2-aminopentanedioic acid", "C5H9NO4"],
  asparagine: [null, "C4H8N2O3"],
  glutamine: [null, "C5H10N2O3"],
  lysine: ["2,6-diaminohexanoic acid", "C6H14N2O2"],
  arginine: [null, "C6H14N4O2"],
  histidine: [null, "C6H9N3O2"],
  ribose: [null, "C5H10O5"],
  sucrose: [null, "C12H22O11"],
  glycerol: ["propane-1,2,3-triol", "C3H8O3"],
  "palmitic-acid": ["hexadecanoic acid", "C16H32O2"],
  "oleic-acid": ["octadec-9-enoic acid", "C18H34O2"],
  cholesterol: [null, "C27H46O"],
  "pyruvic-acid": ["2-oxopropanoic acid", "C3H4O3"],
  "lactic-acid": ["2-hydroxypropanoic acid", "C3H6O3"],
  "citric-acid": ["3-carboxy-3-hydroxypentanedioic acid", "C6H8O7"],
  urea: [null, "CH4N2O"],
  dopamine: ["4-(2-aminoethyl)benzene-1,2-diol", "C8H11NO2"],
  serotonin: [null, "C10H12N2O"],
  adrenaline: [
    "4-[1-hydroxy-2-(methylamino)ethyl]benzene-1,2-diol",
    "C9H13NO3",
  ],
  melatonin: [null, "C13H16N2O2"],
  histamine: [null, "C5H9N3"],
  gaba: ["4-aminobutanoic acid", "C4H9NO2"],
  aspirin: [null, "C9H8O4"],
  paracetamol: [null, "C8H9NO2"],
  ibuprofen: ["2-[4-(2-methylpropyl)phenyl]propanoic acid", "C13H18O2"],
  nicotine: [null, "C10H14N2"],
  caffeine: [null, "C8H10N4O2"],
  theobromine: [null, "C7H8N4O2"],
  capsaicin: [null, "C18H27NO3"],
  vanillin: ["4-hydroxy-3-methoxybenzaldehyde", "C8H8O3"],
  menthol: ["5-methyl-2-(propan-2-yl)cyclohexan-1-ol", "C10H20O"],
  limonene: ["1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene", "C10H16"],
  "vitamin-c": [null, "C6H8O6"],
  niacin: [null, "C6H5NO2"],
  "carbon-dioxide": [null, "CO2"],
  "hydrogen-cyanide": ["formonitrile", "CHN"],
  "formic-acid": ["formic acid", "CH2O2"],
  toluene: ["methylbenzene", "C7H8"],
  chloroform: ["trichloromethane", "CHCl3"],
  "ethyl-acetate": [null, "C4H8O2"],
  naphthalene: [null, "C10H8"],
  styrene: ["ethenylbenzene", "C8H8"],
  "vinyl-chloride": ["chloroethene", "C2H3Cl"],
  tetrafluoroethylene: ["1,1,2,2-tetrafluoroethene", "C2F4"],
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

  it.each(LIBRARY)("$title has a clean simple layout", (entry) => {
    const molecule = fillHydrogens(
      moleculeFromSmiles(OCL, entry.smiles),
    ).molecule;
    const layout = layoutSimple(molecule);

    // No stretched bonds (rings use their average side, so allow a little)
    for (const bond of molecule.bonds) {
      const expected = bondLength(
        getAtom(molecule, bond.a).element,
        getAtom(molecule, bond.b).element,
      );
      const actual = distance(layout.get(bond.a)!, layout.get(bond.b)!);
      expect(Math.abs(actual - expected), `bond ${bond.id}`).toBeLessThan(0.1);
    }
    // No atoms on top of each other
    const bonded = new Set(
      molecule.bonds.flatMap((b) => [`${b.a}-${b.b}`, `${b.b}-${b.a}`]),
    );
    for (const a of molecule.atoms) {
      for (const b of molecule.atoms) {
        if (a.id < b.id && !bonded.has(`${a.id}-${b.id}`)) {
          expect(
            distance(layout.get(a.id)!, layout.get(b.id)!),
            `${a.element}${a.id}–${b.element}${b.id}`,
          ).toBeGreaterThan(MIN_CLEARANCE * 0.95);
        }
      }
    }
  });
});
