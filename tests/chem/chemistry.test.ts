// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import {
  canonicalSmiles,
  flatLayout,
  moleculeFromSmiles,
  realisticLayout,
  structureDiagram,
} from "../../src/chem/chemistry";

const moleculeFromSmilesForTest = (smiles: string) =>
  moleculeFromSmiles(OCL, smiles);
import { distance, dot, normalize, sub } from "../../src/core/layout/vec";
import { fillHydrogens } from "../../src/core/edits";
import {
  bondEnds,
  bondStereoFromPositions,
  parityFromPositions,
  stereoNeighbours,
} from "../../src/core/stereo";
import {
  EMPTY_MOLECULE,
  createMolecule,
  type Molecule,
} from "../../src/core/molecule";
import { DEMOS } from "../../src/dev/demos";
import { Builder } from "../core/helpers";

beforeAll(() => {
  OCL.Resources.registerFromNodejs();
});

const angle = (
  layout: Map<number, { x: number; y: number; z: number }>,
  a: number,
  centre: number,
  b: number,
) => {
  const u = normalize(sub(layout.get(a)!, layout.get(centre)!));
  const v = normalize(sub(layout.get(b)!, layout.get(centre)!));
  return (Math.acos(dot(u, v)) * 180) / Math.PI;
};

describe("canonicalSmiles", () => {
  it("reads empty slots as hydrogens", () => {
    const b = new Builder("C");
    b.add(1, "O");

    expect(canonicalSmiles(OCL, b.molecule)).toBe("CO");
    expect(canonicalSmiles(OCL, b.fill().molecule)).toBe("CO");
  });

  it("gives the same SMILES regardless of build order", () => {
    // Propan-1-ol built from either end
    const a = new Builder("O");
    a.add(a.add(a.add(1)));
    const fromCarbon = new Builder("C");
    const middle = fromCarbon.add(1);
    const end = fromCarbon.add(middle);
    fromCarbon.add(end, "O");

    expect(canonicalSmiles(OCL, a.molecule)).toBe(
      canonicalSmiles(OCL, fromCarbon.molecule),
    );
  });

  it("recognises benzene as aromatic", () => {
    expect(canonicalSmiles(OCL, DEMOS.methylbenzene!())).toBe("Cc1ccccc1");
  });

  it("returns an empty string for an empty molecule", () => {
    expect(canonicalSmiles(OCL, EMPTY_MOLECULE)).toBe("");
  });
});

describe("flatLayout", () => {
  it("lays the skeleton out flat, with drawing-length bonds", () => {
    const b = new Builder("C");
    const c2 = b.add(1);
    const o = b.add(c2, "O");
    const molecule = b.fill().molecule;

    const layout = flatLayout(OCL, molecule)!;

    expect([...layout.keys()].sort()).toEqual(
      molecule.atoms.map((a) => a.id).sort(),
    );
    for (const p of layout.values()) {
      expect(p.z).toBe(0);
    }
    expect(distance(layout.get(1)!, layout.get(c2)!)).toBeCloseTo(1.5);
    expect(distance(layout.get(c2)!, layout.get(o)!)).toBeCloseTo(1.5);
    // A zig-zag, as drawn
    expect(angle(layout, 1, c2, o)).toBeCloseTo(120, 0);
  });

  it("puts each hydrogen on its atom", () => {
    const b = new Builder("C");
    b.add(1, "O");
    const molecule = b.fill().molecule;

    const layout = flatLayout(OCL, molecule)!;

    for (const atom of molecule.atoms.filter((a) => a.element === "H")) {
      const host = molecule.bonds.find(
        (bond) => bond.a === atom.id || bond.b === atom.id,
      )!;
      const other = host.a === atom.id ? host.b : host.a;
      expect(layout.get(atom.id)).toEqual(layout.get(other));
    }
  });

  it("draws a molecule of hydrogen as its atoms", () => {
    const b = new Builder("H");
    const h2 = b.add(1, "H");

    const layout = flatLayout(OCL, b.molecule)!;

    expect(distance(layout.get(1)!, layout.get(h2)!)).toBeGreaterThan(0.5);
  });

  it("returns an empty layout for an empty molecule", () => {
    expect(flatLayout(OCL, EMPTY_MOLECULE)).toEqual(new Map());
  });
});

describe("realisticLayout", () => {
  function layoutOf(molecule: Molecule) {
    const layout = realisticLayout(OCL, molecule);
    expect(layout).not.toBeNull();
    return layout!;
  }

  it("positions every atom of the molecule and nothing else", () => {
    const molecule = DEMOS.isooctane!();
    const layout = layoutOf(molecule);

    expect([...layout.keys()].sort()).toEqual(
      molecule.atoms.map((a) => a.id).sort(),
    );
  });

  it("gives realistic bond lengths", () => {
    const b = new Builder("C");
    const c2 = b.add(1);
    const o = b.add(c2, "O");
    const molecule = b.fill().molecule;
    const layout = layoutOf(molecule);

    expect(distance(layout.get(1)!, layout.get(c2)!)).toBeCloseTo(1.51, 1);
    expect(distance(layout.get(c2)!, layout.get(o)!)).toBeCloseTo(1.42, 1);
  });

  it("makes sp3 carbon tetrahedral, sp2 trigonal and sp linear", () => {
    const molecule = DEMOS.unsaturated!(); // pent-1-en-4-yne: C1=C2–C3–C4≡C5
    const layout = layoutOf(molecule);
    const [c1, c2, c3, c4, c5] = [1, 2, 4, 6, 8];

    expect(angle(layout, c2, c3, c4)).toBeGreaterThan(105);
    expect(angle(layout, c2, c3, c4)).toBeLessThan(115);
    expect(angle(layout, c1, c2, c3)).toBeGreaterThan(118);
    expect(angle(layout, c1, c2, c3)).toBeLessThan(130);
    expect(angle(layout, c3, c4, c5)).toBeGreaterThan(175);
  });

  it("works with empty slots by adding temporary hydrogens", () => {
    const b = new Builder("C");
    b.add(b.add(1));
    const layout = layoutOf(b.molecule); // propane skeleton, no H atoms

    expect(layout.size).toBe(3);
    expect(angle(layout, 1, 2, 4)).toBeCloseTo(112, -1);
  });

  it("puckers cyclohexane out of plane", () => {
    const b = new Builder("C");
    const ring = b.ring(1, "cyclohexane");
    const layout = layoutOf(b.fill().molecule);

    expect(angle(layout, ring[0]!, ring[1]!, ring[2]!)).toBeLessThan(115);
  });

  it("handles single atoms and empty molecules", () => {
    expect(layoutOf(createMolecule("C")).size).toBe(1);
    expect(realisticLayout(OCL, EMPTY_MOLECULE)!.size).toBe(0);
  });
});

describe("structureDiagram", () => {
  it("draws a scalable, theme-coloured skeletal formula", () => {
    const ethanol = new Builder("C");
    ethanol.add(ethanol.add(1), "O");
    const drawn = structureDiagram(OCL, ethanol.fill().molecule)!;

    expect(drawn.svg).toMatch(/^<svg [^>]*viewBox="/);
    // Scalable: no fixed size on the root element
    expect(drawn.svg).not.toMatch(/^<svg [^>]*width=/);
    expect(drawn.width).toBeGreaterThan(0);
    expect(drawn.height).toBeGreaterThan(0);
    // Black follows the theme; hydrogens appear as labels, not atoms
    expect(drawn.svg).not.toContain("rgb(0,0,0)");
    expect(drawn.svg).toContain("currentColor");
    expect(drawn.svg).toContain(">O</text>");
    expect(drawn.svg).not.toContain('class="event"');
  });

  it("leaves out stereochemistry notes and gives each drawing its own id", () => {
    // Alanine: its middle carbon is a stereocentre we don't model
    const alanine = new Builder("C");
    alanine.add(1, "N");
    alanine.add(1);
    const carboxyl = alanine.add(1);
    alanine.order(carboxyl, alanine.add(carboxyl, "O"), 2);
    alanine.add(carboxyl, "O");
    const first = structureDiagram(OCL, alanine.molecule)!;
    const second = structureDiagram(OCL, alanine.molecule)!;

    expect(first.svg).not.toContain("chirality");
    expect(first.svg.match(/id="([^"]+)"/)![1]).not.toBe(
      second.svg.match(/id="([^"]+)"/)![1],
    );
  });

  it("is empty for an empty molecule", () => {
    expect(structureDiagram(OCL, EMPTY_MOLECULE)).toBeNull();
  });

  it("draws stereo as wedges, without R/S, E/Z or unknown-stereo labels", () => {
    const glucose = structureDiagram(
      OCL,
      moleculeFromSmilesForTest("C([C@@H]1[C@H]([C@@H]([C@H](C(O1)O)O)O)O)O"),
    )!;
    // Wedge and hash bonds are drawn as polygons
    expect(glucose.svg).toContain("<polygon");
    for (const label of [">R<", ">S<", ">abs<", ">?<"]) {
      expect(glucose.svg).not.toContain(label);
    }
    const butene = structureDiagram(
      OCL,
      moleculeFromSmilesForTest("C/C=C\\C"),
    )!;
    expect(butene.svg).not.toContain(">Z<");
  });

  it("builds the chosen isomer in realistic mode", () => {
    for (const smiles of ["N[C@@H](C)C(=O)O", "N[C@H](C)C(=O)O"]) {
      const molecule = fillHydrogens(
        moleculeFromSmilesForTest(smiles),
      ).molecule;
      const layout = realisticLayout(OCL, molecule)!;
      const centre = molecule.atoms.find((a) => a.parity)!;
      const order = stereoNeighbours(molecule, centre.id)!;
      expect(
        parityFromPositions(
          layout.get(centre.id)!,
          order.map((id) => layout.get(id)),
        ),
      ).toBe(centre.parity);
    }
    for (const smiles of ["C/C=C/C", "C/C=C\\C"]) {
      const molecule = moleculeFromSmilesForTest(smiles);
      const layout = realisticLayout(OCL, molecule)!;
      const bond = molecule.bonds.find((b) => b.stereo)!;
      const ends = bondEnds(molecule, bond)!;
      expect(
        bondStereoFromPositions(
          layout.get(bond.a)!,
          layout.get(bond.b)!,
          layout.get(ends.a[1]!)!,
          layout.get(ends.b[1]!)!,
        ),
        smiles,
        // Both references are implicit hydrogens here, so the methyls
        // (the other substituents) have the same relation
      ).toBe(bond.stereo);
    }
  });
});

describe("ions and salts", () => {
  const salt = (smiles: string) =>
    fillHydrogens(moleculeFromSmilesForTest(smiles)).molecule;

  it("reads charges from SMILES, including metal ions", () => {
    const m = salt("[Na+].CC(=O)[O-]");
    expect(m.atoms.map((a) => [a.element, a.charge ?? 0])).toEqual([
      ["Na", 1],
      ["C", 0],
      ["C", 0],
      ["O", 0],
      ["O", -1],
      ["H", 0],
      ["H", 0],
      ["H", 0],
    ]);
  });

  it("rejects charges the editor can't represent", () => {
    expect(() => moleculeFromSmilesForTest("[Na]")).toThrow(/Unsupported/);
    expect(() => moleculeFromSmilesForTest("[Cl+]")).toThrow(/Unsupported/);
  });

  it("keeps ions in the SMILES, with P=O and S=O as PubChem has them", () => {
    expect(canonicalSmiles(OCL, salt("[Na+].[Cl-]"))).toBe("[Na+].[Cl-]");
    expect(canonicalSmiles(OCL, salt("C[S+](C)[O-]"))).toBe("CS(C)=O");
    expect(canonicalSmiles(OCL, salt("CO[P+]([O-])(O)O"))).toBe(
      OCL.Molecule.fromSmiles("COP(=O)(O)O").toIsomericSmiles(),
    );
    // Nitrogen can't expand, so nitro keeps its charges
    expect(canonicalSmiles(OCL, salt("C[N+](=O)[O-]"))).toBe("C[N+]([O-])=O");
  });

  it("gives each piece its own conformer and pairs up the ions", () => {
    const m = salt("[Na+].CC(=O)[O-]");
    const layout = realisticLayout(OCL, m)!;

    expect(layout.size).toBe(m.atoms.length);
    expect(distance(layout.get(1)!, layout.get(5)!)).toBeCloseTo(2.8, 5);
    expect(distance(layout.get(2)!, layout.get(3)!)).toBeCloseTo(1.5, 1);
  });

  it("shapes ions MMFF94 has no parameters for", () => {
    const m = salt("[Ca+2].[O-]C(=O)[O-]");
    expect(realisticLayout(OCL, m)?.size).toBe(5);
  });
});
