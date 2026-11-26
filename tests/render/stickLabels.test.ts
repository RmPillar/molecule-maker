import { describe, expect, it } from "vitest";
import type { Layout } from "../../src/core/layout/layout";
import { vec3 } from "../../src/core/layout/vec";
import { withCharge, type Molecule } from "../../src/core/molecule";
import {
  bondHiddenInStick,
  hiddenInStick,
  stickLabel,
} from "../../src/render/stickLabels";
import { labelString } from "../../src/render/materials";
import { Builder } from "../core/helpers";

/** Everything at the origin except where given */
function layoutWith(molecule: Molecule, at: Record<number, number>): Layout {
  return new Map(molecule.atoms.map((a) => [a.id, vec3(at[a.id] ?? 0, 0, 0)]));
}

const text = (molecule: Molecule, id: number, layout?: Layout) => {
  const label = stickLabel(molecule, id, layout ?? new Map());
  return label && labelString(label);
};

describe("stick labels", () => {
  // Ethanol: C1–C2–O, filled with hydrogens
  const b = new Builder("C");
  const c2 = b.add(1);
  const o = b.add(c2, "O");
  const ethanol = b.fill().molecule;

  it("draws carbons as bare corners and folds hydrogens into labels", () => {
    expect(text(ethanol, 1)).toBeNull();
    expect(text(ethanol, c2)).toBeNull();
    expect(text(ethanol, o)).toBe("OH");
  });

  it("hides hydrogens on other atoms, and their bonds", () => {
    for (const atom of ethanol.atoms) {
      expect(hiddenInStick(ethanol, atom.id)).toBe(atom.element === "H");
    }
    for (const bond of ethanol.bonds) {
      const ends = [bond.a, bond.b].map(
        (id) => ethanol.atoms.find((a) => a.id === id)!.element,
      );
      expect(bondHiddenInStick(ethanol, bond)).toBe(ends.includes("H"));
    }
  });

  it("puts the hydrogens on the side away from the bonds", () => {
    expect(text(ethanol, o, layoutWith(ethanol, { [c2]: -1.5 }))).toBe("OH");
    expect(text(ethanol, o, layoutWith(ethanol, { [c2]: 1.5 }))).toBe("HO");
  });

  it("labels a carbon with nothing else drawn, counting its hydrogens", () => {
    const methane = new Builder("C").fill().molecule;

    expect(text(methane, 1)).toBe("CH₄");
  });

  it("labels a charged carbon, and writes charges into labels", () => {
    const b = new Builder("C");
    const n = b.add(1, "N");
    const amine = b.molecule;
    const ammonium = new Builder("N").fill().molecule;
    const charged = {
      ...ammonium,
      atoms: ammonium.atoms.map((a) => (a.id === 1 ? withCharge(a, 1) : a)),
    };
    const cation = {
      ...amine,
      atoms: amine.atoms.map((a) => (a.id === 1 ? withCharge(a, 1) : a)),
    };

    expect(text(amine, n)).toBe("N");
    expect(text(cation, 1)).toBe("C+");
    expect(text(charged, 1)).toBe("NH₃+");
  });

  it("keeps the atoms of a hydrogen molecule", () => {
    const b = new Builder("H");
    const h2 = b.add(1, "H");

    expect(hiddenInStick(b.molecule, 1)).toBe(false);
    expect(text(b.molecule, h2)).toBe("H");
  });
});
