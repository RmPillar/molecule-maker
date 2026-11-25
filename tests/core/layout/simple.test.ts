import { describe, expect, it } from "vitest";
import {
  bondLength,
  layoutSimple,
  MIN_CLEARANCE,
} from "../../../src/core/layout/simple";
import { distance } from "../../../src/core/layout/vec";
import {
  createMolecule,
  EMPTY_MOLECULE,
  getAtom,
  type Molecule,
} from "../../../src/core/molecule";
import { DEMOS } from "../../../src/dev/demos";
import { chain } from "../helpers";

function bondErrors(molecule: Molecule) {
  const layout = layoutSimple(molecule);
  return molecule.bonds
    .map((bond) => {
      const expected = bondLength(
        getAtom(molecule, bond.a).element,
        getAtom(molecule, bond.b).element,
      );
      const actual = distance(layout.get(bond.a)!, layout.get(bond.b)!);
      return Math.abs(actual - expected);
    })
    .filter((error) => error > 1e-6);
}

function closestNonBonded(molecule: Molecule) {
  const layout = layoutSimple(molecule);
  const bonded = new Set(
    molecule.bonds.flatMap((b) => [`${b.a}-${b.b}`, `${b.b}-${b.a}`]),
  );
  let closest = { distance: Infinity, pair: "" };
  for (const a of molecule.atoms) {
    for (const b of molecule.atoms) {
      if (a.id < b.id && !bonded.has(`${a.id}-${b.id}`)) {
        const d = distance(layout.get(a.id)!, layout.get(b.id)!);
        if (d < closest.distance) {
          closest = {
            distance: d,
            pair: `${a.element}${a.id}–${b.element}${b.id}`,
          };
        }
      }
    }
  }
  return closest;
}

describe("layoutSimple", () => {
  it("handles empty and single-atom molecules", () => {
    expect(layoutSimple(EMPTY_MOLECULE).size).toBe(0);
    expect(layoutSimple(createMolecule("C")).get(1)).toEqual({
      x: 0,
      y: 0,
      z: 0,
    });
  });

  it("draws an unbranched chain as a straight line along X", () => {
    const { builder, ids } = chain(6);
    builder.fill();
    const layout = layoutSimple(builder.molecule);
    const carbons = ids.map((id) => layout.get(id)!);

    for (const p of carbons) {
      expect(p.y).toBeCloseTo(carbons[0]!.y);
      expect(p.z).toBeCloseTo(carbons[0]!.z);
    }
    const xs = carbons.map((p) => p.x);
    const sorted = [...xs].sort((a, b) => a - b);
    expect(xs).toSatisfy(
      (v: number[]) =>
        v.join() === sorted.join() || v.join() === [...sorted].reverse().join(),
    );
  });

  it("lays a straight-chain alkane out flat like a displayed formula", () => {
    const molecule = DEMOS.hexane!();
    const layout = layoutSimple(molecule);

    // Every atom of a straight alkane sits in the XY plane
    for (const p of layout.values()) {
      expect(p.z).toBeCloseTo(0);
    }
  });

  it("centres the molecule on the origin", () => {
    const layout = layoutSimple(DEMOS.isooctane!());
    const positions = [...layout.values()];
    const mean = (key: "x" | "y" | "z") =>
      positions.reduce((s, p) => s + p[key], 0) / positions.length;

    expect(mean("x")).toBeCloseTo(0);
    expect(mean("y")).toBeCloseTo(0);
    expect(mean("z")).toBeCloseTo(0);
  });

  it("draws rings as regular polygons", () => {
    const molecule = DEMOS.methylbenzene!();
    const layout = layoutSimple(molecule);
    const ring = molecule.atoms
      .filter((a) => a.id !== 1 && a.element === "C")
      .map((a) => layout.get(a.id)!);
    const centre = ring.reduce(
      (s, p) => ({ x: s.x + p.x / 6, y: s.y + p.y / 6, z: s.z + p.z / 6 }),
      { x: 0, y: 0, z: 0 },
    );
    const radii = ring.map((p) => distance(p, centre));

    for (const r of radii) {
      expect(r).toBeCloseTo(bondLength("C", "C"));
    }
  });

  describe.each(Object.entries(DEMOS))("%s", (_name, build) => {
    const molecule = build();

    it("positions every atom", () => {
      expect(layoutSimple(molecule).size).toBe(molecule.atoms.length);
    });

    it("keeps every bond at its standard length", () => {
      expect(bondErrors(molecule)).toEqual([]);
    });

    it("keeps non-bonded atoms apart", () => {
      const closest = closestNonBonded(molecule);
      expect(closest.distance, closest.pair).toBeGreaterThanOrEqual(
        MIN_CLEARANCE,
      );
    });
  });
});
