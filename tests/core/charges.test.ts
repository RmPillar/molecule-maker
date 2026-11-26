import { describe, expect, it } from "vitest";
import {
  addAtom,
  addSeparateAtom,
  checkAddAtom,
  checkAttach,
  checkBondOrder,
  checkCharge,
  EditError,
  fillHydrogens,
  planRemoval,
  removeAtom,
  replaceAtom,
  setCharge,
} from "../../src/core/edits";
import {
  formatFormula,
  formulaText,
  molarMass,
  molecularFormula,
} from "../../src/core/formula";
import { arrangePieces, ION_DISTANCE } from "../../src/core/layout/pieces";
import { layoutSimple, MIN_CLEARANCE } from "../../src/core/layout/simple";
import { distance, vec3 } from "../../src/core/layout/vec";
import { atomMenu } from "../../src/core/menus";
import {
  createMolecule,
  freeSlots,
  getAtom,
  netCharge,
  type Molecule,
} from "../../src/core/molecule";
import { iupacName } from "../../src/core/naming/namer";
import { writeSmiles } from "../../src/core/smiles";
import { compoundKey } from "../../src/core/stereo";
import type { ElementSymbol } from "../../src/core/elements";
import { bond, Builder } from "./helpers";

/** CH₃–C(=O)–O, ids C1 C2 O3 O4 */
function acetic() {
  const b = new Builder("C");
  const c2 = b.add(1);
  const o3 = b.add(c2, "O");
  b.order(c2, o3, 2);
  const o4 = b.add(c2, "O");
  return { b, c2, o3, o4 };
}

const charged = (m: Molecule, id: number, charge: number) =>
  setCharge(m, id, charge).molecule;
const plus = (m: Molecule, element: ElementSymbol, charge?: number) =>
  addSeparateAtom(m, element, charge).molecule;
const formula = (m: Molecule) => formatFormula(molecularFormula(m));

describe("setCharge", () => {
  it("changes how many bonds the atom makes", () => {
    const m = createMolecule("N");
    expect(freeSlots(m, 1)).toBe(3);
    expect(freeSlots(charged(m, 1, 1), 1)).toBe(4);
    expect(freeSlots(charged(m, 1, -1), 1)).toBe(2);
  });

  it("removes hydrogens that no longer fit, keeping the newest", () => {
    // Like replacing an atom
    const m = new Builder("O").fill().molecule; // water: H2, H4
    const result = setCharge(m, 1, -1);

    expect(result.removed).toEqual([2]);
    expect(formulaText(result.molecule)).toBe("HO⁻");
  });

  it("is refused when the atom's other bonds wouldn't fit", () => {
    const { b, o3 } = acetic();
    // =O makes two bonds; O⁻ only one
    expect(checkCharge(b.molecule, o3, -1)).toEqual({
      ok: false,
      reason: "Oxygen − can only form 1 bond; this atom needs 2",
    });
    expect(() => setCharge(b.molecule, o3, -1)).toThrow(EditError);
  });

  it("only allows the element's charges", () => {
    expect(checkCharge(createMolecule("Cl"), 1, 1)).toEqual({
      ok: false,
      reason: "Chlorine can't have a charge of +",
    });
    expect(checkCharge(createMolecule("Na"), 1, 0)).toEqual({
      ok: false,
      reason: "Sodium is always +",
    });
  });

  it("builds charge-separated groups, like nitro", () => {
    const b = new Builder("C");
    const n = b.add(1, "N");
    const o1 = b.add(n, "O");
    let m = charged(b.molecule, n, 1);
    m = addAtom(m, n, "O").molecule;
    const o2 = m.atoms.at(-1)!.id;
    expect(checkBondOrder(m, bond(m, n, o1), 2).ok).toBe(true);
    m = charged(m, o2, -1);

    expect(freeSlots(m, n)).toBe(1);
    expect(netCharge(m)).toBe(0);
  });
});

describe("separate atoms and ions", () => {
  it("adds metals with their fixed charge and no bonds", () => {
    const m = plus(createMolecule("Cl"), "Na");
    const sodium = m.atoms[1]!;

    expect(sodium).toMatchObject({ element: "Na", charge: 1 });
    expect(m.bonds).toHaveLength(0);
    expect(checkAddAtom(m, sodium.id).ok).toBe(false);
    expect(checkAttach(m, sodium.id).ok).toBe(false);
  });

  it("can add an atom with a chosen charge", () => {
    const m = plus(createMolecule("Na"), "Cl", -1);
    expect(m.atoms[1]).toMatchObject({ element: "Cl", charge: -1 });
    expect(() => addSeparateAtom(m, "Cl", 1)).toThrow(EditError);
  });

  it("starts a molecule from nothing", () => {
    const m = plus({ atoms: [], bonds: [], nextId: 1 }, "Mg");
    expect(m.atoms).toEqual([{ id: 1, element: "Mg", charge: 2 }]);
  });

  it("removes a separate ion on its own, without choosing a side", () => {
    const { b } = acetic();
    const m = plus(b.molecule, "Na");
    const sodium = m.atoms.at(-1)!.id;

    expect(planRemoval(m, sodium)).toEqual({
      kind: "direct",
      removed: [sodium],
    });
  });

  it("only splits the removed atom's own piece", () => {
    // Propane beside Na⁺: removing the middle carbon asks between the ends
    const b = new Builder("C");
    const [middle, end] = b.chain(1, 2) as [number, number];
    const m = plus(b.molecule, "Na");
    const sodium = m.atoms.at(-1)!.id;
    const plan = planRemoval(m, middle);

    expect(plan).toEqual({ kind: "choose", fragments: [[1], [end]] });
    const result = removeAtom(m, middle, 1);
    expect(result.removed.sort((x, y) => x - y)).toEqual([middle, end]);
    expect(result.molecule.atoms.map((a) => a.id)).toEqual([1, sodium]);
  });

  it("keeps a replaced atom's charge when the new element allows it", () => {
    const m = charged(createMolecule("O"), 1, -1);
    expect(getAtom(replaceAtom(m, 1, "S").molecule, 1).charge).toBe(-1);
    expect(getAtom(replaceAtom(m, 1, "C").molecule, 1).charge).toBe(-1);
    expect(getAtom(replaceAtom(m, 1, "Cl").molecule, 1).charge).toBe(-1);
    expect(getAtom(replaceAtom(m, 1, "H").molecule, 1).charge).toBe(-1);
    const nPlus = charged(createMolecule("N"), 1, 1);
    expect(getAtom(replaceAtom(nPlus, 1, "F").molecule, 1).charge).toBe(
      undefined,
    );
  });

  it("fills hydrogens by charged valence", () => {
    const m = fillHydrogens(charged(createMolecule("N"), 1, 1)).molecule;
    expect(formulaText(m)).toBe("H4N⁺");
  });
});

describe("atom menu charges", () => {
  it("offers the element's charges, greying out ones that don't fit", () => {
    const { b, o3 } = acetic();
    const menu = atomMenu(b.molecule, o3);

    expect(menu.charges.map((c) => c.label)).toEqual(["−2", "−1", "0", "+1"]);
    expect(menu.charges.find((c) => c.current)?.charge).toBe(0);
    expect(menu.charges.map((c) => c.availability.ok)).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });

  it("reports slots at the current charge and hides fixed charges", () => {
    const n = charged(createMolecule("N"), 1, 1);
    expect(atomMenu(n, 1)).toMatchObject({ valence: 4, charge: 1 });
    expect(atomMenu(createMolecule("Na"), 1).charges).toEqual([]);
  });
});

describe("formula with charges", () => {
  it("shows the net charge", () => {
    const { b, o4 } = acetic();
    const acetate = charged(b.molecule, o4, -1);

    expect(formula(acetate)).toBe("C2H3O2");
    expect(formulaText(acetate)).toBe("C2H3O2⁻");
    expect(formulaText(plus(acetate, "Na"))).toBe("C2H3NaO2");
  });

  it("writes carbon-free salts ion by ion, cations first", () => {
    const nacl = plus(plus(createMolecule("Cl"), "Na"), "Cl", -1);
    expect(formula(plus(createMolecule("Na"), "Cl", -1))).toBe("NaCl");
    // Cl (neutral, with an implicit H) + Na⁺ + Cl⁻: not a salt, but still
    // ion by ion
    expect(formula(nacl)).toBe("NaClHCl");

    const cacl2 = plus(plus(createMolecule("Mg"), "Cl", -1), "Cl", -1);
    expect(formula(cacl2)).toBe("MgCl2");

    let ammonium = fillHydrogens(charged(createMolecule("N"), 1, 1)).molecule;
    ammonium = plus(ammonium, "Cl", -1);
    expect(formula(ammonium)).toBe("NH4Cl");
  });

  it("counts electrons as nothing for molar mass", () => {
    const water = createMolecule("O");
    expect(molarMass(charged(water, 1, -1))).toBeCloseTo(17.007, 3);
  });

  it("changes the compound key with the charge", () => {
    const m = createMolecule("N");
    expect(compoundKey(charged(m, 1, 1))).not.toBe(compoundKey(m));
    expect(compoundKey(plus(createMolecule("Na"), "H", -1))).toContain("H^-1");
  });
});

describe("SMILES with charges", () => {
  it("writes charges in bracket atoms and joins pieces with dots", () => {
    const { b, o4 } = acetic();
    const salt = plus(charged(b.molecule, o4, -1), "Na");

    expect(writeSmiles(salt)).toBe("[CH3:1][C:2](=[O:3])[O-:4].[Na+:5]");
    expect(writeSmiles(plus(createMolecule("Mg"), "Cl", -1))).toBe(
      "[Mg+2:1].[Cl-:2]",
    );
  });

  it("writes hydrogen ions instead of dropping them", () => {
    expect(writeSmiles(plus(createMolecule("Na"), "H", -1))).toBe(
      "[Na+:1].[H-:2]",
    );
  });
});

describe("naming ions and salts", () => {
  const name = iupacName;

  it("names simple ions", () => {
    expect(name(createMolecule("Na"))).toBe("sodium");
    expect(name(charged(createMolecule("Cl"), 1, -1))).toBe("chloride");
    expect(name(charged(createMolecule("N"), 1, 1))).toBe("ammonium");
    expect(name(charged(createMolecule("O"), 1, -1))).toBe("hydroxide");
  });

  it("names carboxylates, alkoxides and thiolates", () => {
    const { b, o4 } = acetic();
    expect(name(charged(b.molecule, o4, -1))).toBe("acetate");

    const propanoic = new Builder("C");
    const c3 = propanoic.chain(1, 2)[1]!;
    const o = propanoic.add(c3, "O");
    propanoic.order(c3, o, 2);
    const oh = propanoic.add(c3, "O");
    expect(name(charged(propanoic.molecule, oh, -1))).toBe("propanoate");

    const methanol = new Builder("C");
    const o1 = methanol.add(1, "O");
    expect(name(charged(methanol.fill().molecule, o1, -1))).toBe("methanolate");

    const thiol = new Builder("C");
    const s = thiol.add(thiol.add(1), "S");
    expect(name(charged(thiol.molecule, s, -1))).toBe("ethanethiolate");
  });

  it("names protonated amines", () => {
    const b = new Builder("C");
    const n = b.add(1, "N");
    expect(name(charged(b.fill().molecule, n, 1))).toBe("methanaminium");
  });

  it("names salts cation first, each ion once", () => {
    const { b, o4 } = acetic();
    expect(name(plus(charged(b.molecule, o4, -1), "Na"))).toBe(
      "sodium acetate",
    );
    const mgcl2 = plus(plus(createMolecule("Mg"), "Cl", -1), "Cl", -1);
    expect(name(mgcl2)).toBe("magnesium chloride");
  });

  it("leaves anything else to PubChem", () => {
    // Not neutral overall, or a neutral piece among ions
    expect(name(plus(createMolecule("Na"), "Na"))).toBeNull();
    expect(name(plus(createMolecule("C"), "Na"))).toBeNull();
    // A nitro group's charges, and a quaternary ammonium
    const nitro = new Builder("C");
    const n = nitro.add(1, "N");
    const o = nitro.add(n, "O");
    nitro.order(n, o, 2);
    let m = charged(nitro.molecule, n, 1);
    m = addAtom(m, n, "O").molecule;
    m = charged(m, m.atoms.at(-1)!.id, -1);
    expect(name(m)).toBeNull();

    const quat = new Builder("N");
    quat.add(1);
    quat.add(1);
    quat.add(1);
    let q = charged(quat.molecule, 1, 1);
    q = addAtom(q, 1, "C").molecule;
    expect(name(q)).toBeNull();
  });

  it("only names an anion when every principal group is deprotonated", () => {
    const b = new Builder("O");
    const c1 = b.add(1);
    const c2 = b.add(c1);
    const o = b.add(c2, "O");
    // HO–CH2–CH2–O⁻
    expect(name(charged(b.molecule, o, -1))).toBeNull();
    // ⁻O–CH2–CH2–O⁻
    expect(name(charged(charged(b.molecule, o, -1), 1, -1))).toBe(
      "ethane-1,2-diolate",
    );
  });
});

describe("arranging pieces", () => {
  it("puts a counter-ion next to the oppositely charged atom", () => {
    const { b, o4 } = acetic();
    const salt = plus(charged(b.fill().molecule, o4, -1), "Na");
    const sodium = salt.atoms.at(-1)!.id;
    const layout = layoutSimple(salt);

    expect(distance(layout.get(sodium)!, layout.get(o4)!)).toBeCloseTo(
      ION_DISTANCE,
      5,
    );
    for (const atom of salt.atoms) {
      if (atom.id !== sodium) {
        expect(
          distance(layout.get(sodium)!, layout.get(atom.id)!),
        ).toBeGreaterThan(MIN_CLEARANCE);
      }
    }
  });

  it("shares counter-ions between charged atoms", () => {
    // Two Cl⁻ around Mg²⁺: each sits beside the magnesium, apart
    const m = plus(plus(createMolecule("Mg"), "Cl", -1), "Cl", -1);
    const layout = layoutSimple(m);

    expect(distance(layout.get(1)!, layout.get(2)!)).toBeCloseTo(
      ION_DISTANCE,
      5,
    );
    expect(distance(layout.get(1)!, layout.get(3)!)).toBeCloseTo(
      ION_DISTANCE,
      5,
    );
    expect(distance(layout.get(2)!, layout.get(3)!)).toBeGreaterThan(4);
  });

  it("puts uncharged pieces beside the rest", () => {
    const m = plus(createMolecule("C"), "Cl", 0);
    const layout = arrangePieces(
      m,
      new Map([
        [1, vec3(0, 0, 0)],
        [2, vec3(0, 0, 0)],
      ]),
    );
    expect(layout.get(2)!.x).toBeGreaterThan(2);
  });

  it("leaves a single piece alone", () => {
    const m = createMolecule("C");
    const layout = new Map([[1, vec3(1, 2, 3)]]);
    expect(arrangePieces(m, layout)).toBe(layout);
  });
});
