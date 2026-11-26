// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { moleculeFromSmiles } from "../../../src/chem/chemistry";
import { fillHydrogens, setAtomParity } from "../../../src/core/edits";
import {
  bondLength,
  layoutSimple,
  MIN_CLEARANCE,
} from "../../../src/core/layout/simple";
import { distance } from "../../../src/core/layout/vec";
import { getAtom, type Molecule } from "../../../src/core/molecule";
import {
  bondEnds,
  bondStereoFromPositions,
  IMPLICIT_H,
  parityFromPositions,
  stereoNeighbours,
} from "../../../src/core/stereo";

beforeAll(() => {
  OCL.Resources.registerFromNodejs();
});

/** Checks the simple layout shows every chosen configuration, cleanly */
function expectShown(molecule: Molecule) {
  const layout = layoutSimple(molecule);
  for (const atom of molecule.atoms) {
    const order = atom.parity ? stereoNeighbours(molecule, atom.id) : null;
    if (atom.parity && order) {
      const shown = parityFromPositions(
        layout.get(atom.id)!,
        order.map((id) => (id === IMPLICIT_H ? undefined : layout.get(id))),
      );
      expect(shown, `atom ${atom.id}`).toBe(atom.parity);
    }
  }
  for (const bond of molecule.bonds) {
    const ends = bond.stereo ? bondEnds(molecule, bond) : null;
    if (bond.stereo && ends) {
      const a = layout.get(bond.a)!;
      const b = layout.get(bond.b)!;
      // An implicit reference: use the end's other substituent, opposite
      const ref = (_end: number, side: number[]) =>
        side[0] === IMPLICIT_H ? layout.get(side[1]!)! : layout.get(side[0]!)!;
      let shown = bondStereoFromPositions(
        a,
        b,
        ref(bond.a, ends.a),
        ref(bond.b, ends.b),
      );
      const flips = [ends.a, ends.b].filter((s) => s[0] === IMPLICIT_H).length;
      if (flips % 2 === 1) {
        shown = shown === "cis" ? "trans" : "cis";
      }
      expect(shown, `bond ${bond.id}`).toBe(bond.stereo);
    }
  }
  for (const bond of molecule.bonds) {
    const expected = bondLength(
      getAtom(molecule, bond.a).element,
      getAtom(molecule, bond.b).element,
    );
    expect(
      Math.abs(distance(layout.get(bond.a)!, layout.get(bond.b)!) - expected),
      `bond ${bond.id} length`,
    ).toBeLessThan(0.1);
  }
  const bonded = new Set(
    molecule.bonds.flatMap((b) => [`${b.a}-${b.b}`, `${b.b}-${b.a}`]),
  );
  for (const p of molecule.atoms) {
    for (const q of molecule.atoms) {
      if (p.id < q.id && !bonded.has(`${p.id}-${q.id}`)) {
        // Tilting crowded fused-ring centres (cholesterol) can bring two
        // small hydrogens close, though their balls (radius about 0.23 Å)
        // still don't overlap; anything heavier must stay well apart
        const limit =
          p.element === "H" && q.element === "H" ? 0.5 : MIN_CLEARANCE * 0.9;
        expect(
          distance(layout.get(p.id)!, layout.get(q.id)!),
          `${p.element}${p.id}–${q.element}${q.id}`,
        ).toBeGreaterThan(limit);
      }
    }
  }
}

const smiles = (s: string, fill = true) => {
  const m = moleculeFromSmiles(OCL, s);
  return fill ? fillHydrogens(m).molecule : m;
};

describe("simple layout stereochemistry", () => {
  it.each([
    ["L-alanine", "N[C@@H](C)C(=O)O"],
    ["D-alanine", "N[C@H](C)C(=O)O"],
    ["(2R,3S)-threonine", "C[C@@H](O)[C@H](N)C(=O)O"],
    ["(2S,3S)-threonine", "C[C@H](O)[C@H](N)C(=O)O"],
    ["(2R,3R)-threonine", "C[C@@H](O)[C@@H](N)C(=O)O"],
    ["(2S,3R)-threonine", "C[C@H](O)[C@@H](N)C(=O)O"],
    ["D-glucose", "OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],

    ["(E)-but-2-ene", "C/C=C/C"],
    ["(Z)-but-2-ene", "C/C=C\\C"],
    ["(Z)-oleic acid", "CCCCCCCC/C=C\\CCCCCCCC(=O)O"],
  ])("%s", (_, s) => {
    const withH = smiles(s);
    expect(
      withH.atoms.some((a) => a.parity) || withH.bonds.some((b) => b.stereo),
    ).toBe(true);
    expectShown(withH);
    expectShown(smiles(s, false));
  });

  it("shows cholesterol's centres once its hydrogens are drawn", () => {
    // A ring-fusion CH with an implied hydrogen has nothing it can move
    // without bending the rings, so its hand only shows once the hydrogen
    // is explicit (realistic mode and the 2D diagram show it regardless)
    expectShown(
      smiles(
        "CC(C)CCC[C@@H](C)[C@H]1CC[C@H]2[C@@H]3CC=C4C[C@@H](O)CC[C@]4(C)[C@H]3CC[C@]12C",
      ),
    );
  });

  it("follows a centre switched from one hand to the other", () => {
    const molecule = smiles("N[C@@H](C)C(=O)O");
    const centre = molecule.atoms.find((a) => a.parity)!;
    const other = centre.parity === "cw" ? "ccw" : "cw";
    expectShown(setAtomParity(molecule, centre.id, other));
  });
});
