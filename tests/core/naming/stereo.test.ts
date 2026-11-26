// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import {
  moleculeFromSmiles,
  stereoAnalysis,
} from "../../../src/chem/chemistry";
import { iupacName, type StereoLabels } from "../../../src/core/naming/namer";

beforeAll(() => {
  OCL.Resources.registerFromNodejs();
});

/** The local name, with CIP labels from the chemistry code as in the app */
function name(smiles: string): string | null {
  const molecule = moleculeFromSmiles(OCL, smiles);
  const analysis = stereoAnalysis(OCL, molecule);
  const labels: StereoLabels = {
    centres: new Map(
      analysis.centres.flatMap((c) => (c.label ? [[c.atomId, c.label]] : [])),
    ),
    bonds: new Map(
      analysis.bonds.flatMap((b) => (b.label ? [[b.bondId, b.label]] : [])),
    ),
  };
  return iupacName(molecule, labels);
}

describe("stereodescriptors in names", () => {
  it.each([
    ["C[C@@H](O)CC", "(2R)-butan-2-ol"],
    ["C[C@H](O)CC", "(2S)-butan-2-ol"],
    ["N[C@@H](C)C(=O)O", "(2S)-2-aminopropanoic acid"],
    ["C/C=C/C", "(2E)-but-2-ene"],
    ["C/C=C\\C", "(2Z)-but-2-ene"],
    ["CC/C=C/C(=O)O", "(2E)-pent-2-enoic acid"],
    ["C[C@@H](O)[C@H](N)C(=O)O", "(2S,3R)-2-amino-3-hydroxybutanoic acid"],
    // Meso: either numbering works, and R gets the lower locant
    ["C[C@@H](O)[C@H](C)O", "(2R,3S)-butane-2,3-diol"],
    // Unspecified stereo is left out, as before
    ["CC(O)CC", "butan-2-ol"],
    ["CC=CC", "but-2-ene"],
  ])("%s → %s", (smiles, expected) => {
    expect(name(smiles)).toBe(expected);
  });

  it("gives up on a stereocentre inside a substituent", () => {
    // (2S)-butan-2-yl on a cyclohexane: its descriptor would need to go
    // inside the substituent prefix
    expect(name("C[C@H](CC)C1CCCCC1")).toBeNull();
  });
});
