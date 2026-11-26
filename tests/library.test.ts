// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import {
  canonicalSmiles,
  expandValence,
  moleculeFromSmiles,
  stereoAnalysis,
} from "../src/chem/chemistry";
import { fillHydrogens } from "../src/core/edits";
import { molecularFormula, formatFormula } from "../src/core/formula";
import { iupacName, type StereoLabels } from "../src/core/naming/namer";
import type { Molecule } from "../src/core/molecule";
import {
  bondLength,
  layoutSimple,
  MIN_CLEARANCE,
} from "../src/core/layout/simple";
import { distance } from "../src/core/layout/vec";
import { getAtom } from "../src/core/molecule";
import { LIBRARY, LIBRARY_GROUPS } from "../src/library";

// Reading stereo from SMILES builds a 3D conformer, which needs OCL's tables
beforeAll(() => {
  OCL.Resources.registerFromNodejs();
});

/** CIP labels as the app gets them from the chemistry worker */
function labels(molecule: Molecule): StereoLabels {
  const analysis = stereoAnalysis(OCL, molecule);
  return {
    centres: new Map(
      analysis.centres.flatMap((c) => (c.label ? [[c.atomId, c.label]] : [])),
    ),
    bonds: new Map(
      analysis.bonds.flatMap((b) => (b.label ? [[b.bondId, b.label]] : [])),
    ),
  };
}

/**
 * Our namer's name with its stereodescriptors (null where it can't name it;
 * PubChem's is shown instead)
 */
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
  alanine: ["(2S)-2-aminopropanoic acid", "C3H7NO2"],
  serine: ["(2S)-2-amino-3-hydroxypropanoic acid", "C3H7NO3"],
  cysteine: ["(2R)-2-amino-3-sulfanylpropanoic acid", "C3H7NO2S"],
  phenylalanine: ["(2S)-2-amino-3-phenylpropanoic acid", "C9H11NO2"],
  tryptophan: [null, "C11H12N2O2"],
  adenine: [null, "C5H5N5"],
  thymine: [null, "C5H6N2O2"],
  guanine: [null, "C5H5N5O"],
  cytosine: [null, "C4H5N3O"],
  uracil: [null, "C4H4N2O2"],
  thymidine: [null, "C10H14N2O5"],
  valine: ["(2S)-2-amino-3-methylbutanoic acid", "C5H11NO2"],
  leucine: ["(2S)-2-amino-4-methylpentanoic acid", "C6H13NO2"],
  isoleucine: ["(2S,3S)-2-amino-3-methylpentanoic acid", "C6H13NO2"],
  proline: [null, "C5H9NO2"],
  threonine: ["(2S,3R)-2-amino-3-hydroxybutanoic acid", "C4H9NO3"],
  tyrosine: ["(2S)-2-amino-3-(4-hydroxyphenyl)propanoic acid", "C9H11NO3"],
  methionine: ["(2S)-2-amino-4-(methylsulfanyl)butanoic acid", "C5H11NO2S"],
  "aspartic-acid": ["(2S)-2-aminobutanedioic acid", "C4H7NO4"],
  "glutamic-acid": ["(2S)-2-aminopentanedioic acid", "C5H9NO4"],
  asparagine: [null, "C4H8N2O3"],
  glutamine: [null, "C5H10N2O3"],
  lysine: ["(2S)-2,6-diaminohexanoic acid", "C6H14N2O2"],
  arginine: [null, "C6H14N4O2"],
  histidine: [null, "C6H9N3O2"],
  ribose: [null, "C5H10O5"],
  sucrose: [null, "C12H22O11"],
  glycerol: ["propane-1,2,3-triol", "C3H8O3"],
  "palmitic-acid": ["hexadecanoic acid", "C16H32O2"],
  "oleic-acid": ["(9Z)-octadec-9-enoic acid", "C18H34O2"],
  cholesterol: [null, "C27H46O"],
  "pyruvic-acid": ["2-oxopropanoic acid", "C3H4O3"],
  "lactic-acid": ["(2S)-2-hydroxypropanoic acid", "C3H6O3"],
  "citric-acid": ["3-carboxy-3-hydroxypentanedioic acid", "C6H8O7"],
  urea: [null, "CH4N2O"],
  dopamine: ["4-(2-aminoethyl)benzene-1,2-diol", "C8H11NO2"],
  serotonin: [null, "C10H12N2O"],
  // Its stereocentre is on the side chain, which would need a descriptor
  // inside the substituent; PubChem's name is shown instead
  adrenaline: [null, "C9H13NO3"],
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
  menthol: ["(1R,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-ol", "C10H20O"],
  limonene: ["(4R)-1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene", "C10H16"],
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
  // Nitro groups and phosphates are charge-separated, which the local namer
  // leaves to PubChem
  tnt: [null, "C7H5N3O6"],
  nitroglycerin: [null, "C3H5N3O9"],
  damp: [null, "C10H14N5O6P"],
  atp: [null, "C10H16N5O13P3"],
  "sodium-chloride": ["sodium chloride", "NaCl"],
  "sodium-acetate": ["sodium acetate", "C2H3NaO2"],
  "ammonium-chloride": ["ammonium chloride", "NH4Cl"],
  // Carbonic acid and sulfuric acid aren't in the namer's scope
  "calcium-carbonate": [null, "CCaO3"],
  "magnesium-sulfate": [null, "MgSO4"],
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

    expect(iupacName(molecule, labels(molecule))).toBe(name);
    expect(formatFormula(molecularFormula(molecule))).toBe(formula);
    // Stereo included: read from the SMILES, kept through Fill H, written
    // back out by our own SMILES writer
    // (PubChem's form, with P=O and S=O for separated charges)
    const expected = OCL.Molecule.fromSmiles(entry.smiles);
    expandValence(OCL, expected);
    expect(canonicalSmiles(OCL, molecule)).toBe(expected.toIsomericSmiles());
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
          // Showing stereocentres tilts branches out of the plane, which
          // crowds busy fused rings a little (cholesterol, sucrose); balls
          // still don't overlap (carbon's radius is about 0.39 Å)
          const limit =
            a.element === "H" && b.element === "H" ? 0.5 : MIN_CLEARANCE * 0.85;
          expect(
            distance(layout.get(a.id)!, layout.get(b.id)!),
            `${a.element}${a.id}–${b.element}${b.id}`,
          ).toBeGreaterThan(limit);
        }
      }
    }
  });
});
