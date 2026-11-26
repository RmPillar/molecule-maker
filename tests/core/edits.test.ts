import { describe, expect, it } from "vitest";
import {
  addAtom,
  addRing,
  attachMolecule,
  checkAttach,
  checkConnect,
  connectAtoms,
  connectableAtoms,
  checkAddAtom,
  checkAddRing,
  checkBondOrder,
  checkRemoveBond,
  checkReplaceAtom,
  EditError,
  fillHydrogens,
  planRemoval,
  removeAtom,
  removeBond,
  replaceAtom,
  setBondOrder,
} from "../../src/core/edits";
import {
  attachedHydrogens,
  bondBetween,
  createMolecule,
  freeSlots,
  totalFreeSlots,
} from "../../src/core/molecule";
import { renumber } from "../../src/core/serialise";
import { bond, Builder, chain, elementCounts } from "./helpers";

describe("addAtom", () => {
  it("bonds the new atom to the parent with a single bond", () => {
    const start = createMolecule("C");
    const { molecule, atomId } = addAtom(start, 1, "O");

    expect(molecule.atoms).toHaveLength(2);
    expect(bondBetween(molecule, 1, atomId)?.order).toBe(1);
    expect(freeSlots(molecule, 1)).toBe(3);
    expect(freeSlots(molecule, atomId)).toBe(1);
  });

  it("leaves the original molecule untouched", () => {
    const start = createMolecule("C");
    addAtom(start, 1, "H");

    expect(start.atoms).toHaveLength(1);
    expect(start.bonds).toHaveLength(0);
  });

  it("is unavailable when the parent has no free slots", () => {
    const builder = new Builder("H");
    builder.add(1, "Cl");

    expect(checkAddAtom(builder.molecule, 1)).toEqual({
      ok: false,
      reason: "Hydrogen has no free bond slots",
    });
    expect(() => addAtom(builder.molecule, 1, "C")).toThrow(EditError);
  });

  it("is unavailable on a fully bonded carbon", () => {
    const builder = new Builder("C").fill();

    expect(checkAddAtom(builder.molecule, 1).ok).toBe(false);
  });
});

describe("addRing", () => {
  it("adds a cyclohexane ring attached through its first atom", () => {
    const start = createMolecule("O");
    const { molecule, atomIds } = addRing(start, 1, "cyclohexane");

    expect(atomIds).toHaveLength(6);
    expect(elementCounts(molecule)).toEqual({ O: 1, C: 6 });
    expect(molecule.bonds).toHaveLength(7);
    expect(bondBetween(molecule, 1, atomIds[0]!)).toBeDefined();
    expect(freeSlots(molecule, atomIds[0]!)).toBe(1);
    for (const id of atomIds.slice(1)) {
      expect(freeSlots(molecule, id)).toBe(2);
    }
  });

  it("adds benzene with alternating double bonds", () => {
    const { molecule, atomIds } = addRing(createMolecule("C"), 1, "benzene");
    const ringOrders = atomIds.map(
      (id, i) => bondBetween(molecule, id, atomIds[(i + 1) % 6]!)?.order,
    );

    expect(ringOrders).toEqual([2, 1, 2, 1, 2, 1]);
    expect(freeSlots(molecule, atomIds[0]!)).toBe(0);
    for (const id of atomIds.slice(1)) {
      expect(freeSlots(molecule, id)).toBe(1);
    }
  });

  it("is unavailable when the parent has no free slots", () => {
    const builder = new Builder("Cl");
    builder.add(1, "C");

    expect(checkAddRing(builder.molecule, 1).ok).toBe(false);
  });
});

describe("planRemoval / removeAtom", () => {
  it("removes a chain end directly", () => {
    const { builder, ids } = chain(3);

    expect(planRemoval(builder.molecule, ids[2]!)).toEqual({
      kind: "direct",
      removed: [ids[2]],
    });
  });

  it("takes a removed atom's own hydrogens with it", () => {
    const { builder, ids } = chain(2);
    builder.fill();
    const hydrogens = attachedHydrogens(builder.molecule, ids[1]!);

    const { molecule, removed } = removeAtom(builder.molecule, ids[1]!);

    expect(removed.sort()).toEqual([ids[1]!, ...hydrogens].sort());
    expect(elementCounts(molecule)).toEqual({ C: 1, H: 3 });
  });

  it("asks which side to keep when removing from the middle of a chain", () => {
    const { builder, ids } = chain(4);
    builder.fill();

    const plan = planRemoval(builder.molecule, ids[1]!);

    expect(plan.kind).toBe("choose");
    if (plan.kind === "choose") {
      expect(plan.fragments).toHaveLength(2);
      expect(plan.fragments[0]).toContain(ids[0]);
      expect(plan.fragments[1]).toContain(ids[2]);
      expect(plan.fragments[1]).toContain(ids[3]);
    }
  });

  it("offers three fragments at a three-way branch point", () => {
    // 2-methylpropane: central carbon with three methyls
    const builder = new Builder("C");
    builder.add(1);
    builder.add(1);
    builder.add(1);

    const plan = planRemoval(builder.molecule, 1);

    expect(plan.kind === "choose" && plan.fragments).toHaveLength(3);
  });

  it("offers four fragments at a quaternary carbon", () => {
    const builder = new Builder("C");
    for (let i = 0; i < 4; i++) {
      builder.add(1);
    }

    const plan = planRemoval(builder.molecule, 1);

    expect(plan.kind === "choose" && plan.fragments).toHaveLength(4);
  });

  it("removes a ring atom directly because the ring stays connected", () => {
    const builder = new Builder("C");
    const ring = builder.ring(1, "cyclohexane");

    expect(planRemoval(builder.molecule, ring[3]!).kind).toBe("direct");
  });

  it("removes a hydrogen directly", () => {
    const builder = new Builder("C").fill();
    const [h] = attachedHydrogens(builder.molecule, 1);

    expect(planRemoval(builder.molecule, h!)).toEqual({
      kind: "direct",
      removed: [h],
    });
  });

  it("can remove the last atom", () => {
    const { molecule } = removeAtom(createMolecule("C"), 1);

    expect(molecule.atoms).toEqual([]);
  });

  it("requires a fragment choice when the molecule would split", () => {
    const { builder, ids } = chain(3);

    expect(() => removeAtom(builder.molecule, ids[1]!)).toThrow(EditError);
    expect(() => removeAtom(builder.molecule, ids[1]!, ids[1]!)).toThrow(
      EditError,
    );
  });

  it("keeps the chosen fragment and discards the rest", () => {
    // Propan-1-ol skeleton, remove the middle carbon and keep the C–O end
    const { builder, ids } = chain(3);
    const o = builder.add(ids[2]!, "O");
    builder.fill();

    const { molecule } = removeAtom(builder.molecule, ids[1]!, o);

    expect(elementCounts(molecule)).toEqual({ C: 1, O: 1, H: 3 });
    expect(molecule.atoms.map((a) => a.id)).toContain(ids[2]);
    expect(molecule.atoms.map((a) => a.id)).not.toContain(ids[0]);
  });
});

describe("setBondOrder", () => {
  it("raises an order when both atoms have free slots", () => {
    const { builder, ids } = chain(2);
    const id = bond(builder.molecule, ids[0]!, ids[1]!);

    const { molecule, removed } = setBondOrder(builder.molecule, id, 3);

    expect(removed).toEqual([]);
    expect(bondBetween(molecule, ids[0]!, ids[1]!)?.order).toBe(3);
  });

  it("removes one hydrogen from each end to make a double bond", () => {
    const { builder, ids } = chain(2);
    builder.fill(); // ethane
    const id = bond(builder.molecule, ids[0]!, ids[1]!);

    const { molecule, removed } = setBondOrder(builder.molecule, id, 2);

    expect(removed).toHaveLength(2);
    expect(elementCounts(molecule)).toEqual({ C: 2, H: 4 }); // ethene
    expect(totalFreeSlots(molecule)).toBe(0);
  });

  it("removes two hydrogens from each end to make a triple bond", () => {
    const { builder, ids } = chain(2);
    builder.fill();
    const id = bond(builder.molecule, ids[0]!, ids[1]!);

    const { molecule } = setBondOrder(builder.molecule, id, 3);

    expect(elementCounts(molecule)).toEqual({ C: 2, H: 2 }); // ethyne
  });

  it("only removes the hydrogens it needs", () => {
    // One free slot on each carbon already, so a double bond needs no removals
    const { builder, ids } = chain(2);
    builder.add(ids[0]!, "H");
    builder.add(ids[0]!, "H");
    builder.add(ids[1]!, "H");
    builder.add(ids[1]!, "H");
    const id = bond(builder.molecule, ids[0]!, ids[1]!);

    expect(setBondOrder(builder.molecule, id, 2).removed).toEqual([]);
  });

  it("swaps an O–H hydrogen for a C=O double bond", () => {
    // Methanol → methanal
    const builder = new Builder("C");
    const o = builder.add(1, "O");
    builder.fill();

    const { molecule } = setBondOrder(
      builder.molecule,
      bond(builder.molecule, 1, o),
      2,
    );

    expect(elementCounts(molecule)).toEqual({ C: 1, O: 1, H: 2 });
  });

  it("refuses orders beyond an element's valence", () => {
    const builder = new Builder("C");
    const o = builder.add(1, "O");
    const h = builder.add(1, "H");

    expect(
      checkBondOrder(builder.molecule, bond(builder.molecule, 1, o), 3),
    ).toEqual({
      ok: false,
      reason: "Oxygen can only form 2 bonds",
    });
    expect(
      checkBondOrder(builder.molecule, bond(builder.molecule, 1, h), 2),
    ).toEqual({
      ok: false,
      reason: "Hydrogen can only form 1 bond",
    });
  });

  it("refuses when there aren't enough slots even after removing hydrogens", () => {
    // Central carbon bonded to four carbons has nothing to give up
    const builder = new Builder("C");
    const first = builder.add(1);
    builder.add(1);
    builder.add(1);
    builder.add(1);

    expect(
      checkBondOrder(builder.molecule, bond(builder.molecule, 1, first), 2),
    ).toEqual({
      ok: false,
      reason: "Carbon doesn't have enough free slots",
    });
  });

  it("lowers an order without adding hydrogens", () => {
    const { builder, ids } = chain(2);
    builder.order(ids[0]!, ids[1]!, 3).fill();
    const id = bond(builder.molecule, ids[0]!, ids[1]!);

    const { molecule, removed } = setBondOrder(builder.molecule, id, 1);

    expect(removed).toEqual([]);
    expect(elementCounts(molecule)).toEqual({ C: 2, H: 2 });
    expect(totalFreeSlots(molecule)).toBe(4);
  });
});

describe("fillHydrogens", () => {
  it("turns a lone carbon into methane", () => {
    const { molecule, added } = fillHydrogens(createMolecule("C"));

    expect(added).toHaveLength(4);
    expect(elementCounts(molecule)).toEqual({ C: 1, H: 4 });
  });

  it("respects multiple bonds", () => {
    const { builder, ids } = chain(2);
    builder.order(ids[0]!, ids[1]!, 2);

    const { molecule } = fillHydrogens(builder.molecule);

    expect(elementCounts(molecule)).toEqual({ C: 2, H: 4 });
  });

  it("doesn't bond hydrogens to a lone hydrogen", () => {
    const { added } = fillHydrogens(createMolecule("H"));

    expect(added).toEqual([]);
  });

  it("returns the same molecule when nothing needs filling", () => {
    const filled = fillHydrogens(createMolecule("C")).molecule;

    expect(fillHydrogens(filled).molecule).toBe(filled);
  });
});

describe("replaceAtom", () => {
  it("changes the element and keeps the atom's id and bonds", () => {
    const { builder, ids } = chain(3);
    const middle = ids[1]!;
    const { molecule, removed } = replaceAtom(builder.molecule, middle, "N");

    expect(molecule.atoms.find((a) => a.id === middle)?.element).toBe("N");
    expect(molecule.bonds).toEqual(builder.molecule.bonds);
    expect(removed).toEqual([]);
  });

  it("removes hydrogens that no longer fit", () => {
    // Methane → oxygen keeps two of the four hydrogens (water)
    const methane = new Builder("C").fill().molecule;
    const { molecule, removed } = replaceAtom(methane, 1, "O");

    expect(removed).toHaveLength(2);
    expect(elementCounts(molecule)).toEqual({ O: 1, H: 2 });
  });

  it("refuses an element without room for the heavy-atom bonds", () => {
    const { builder, ids } = chain(3);
    const middle = ids[1]!;

    expect(checkReplaceAtom(builder.molecule, middle, "Cl")).toEqual({
      ok: false,
      reason: "Chlorine can only form 1 bond; this atom needs 2",
    });
    expect(checkReplaceAtom(builder.molecule, middle, "O").ok).toBe(true);
    expect(() => replaceAtom(builder.molecule, middle, "F")).toThrow(EditError);
  });

  it("counts double bonds towards the room needed", () => {
    const builder = new Builder("C");
    const oxygen = builder.add(1, "O");
    builder.order(1, oxygen, 2);

    expect(checkReplaceAtom(builder.molecule, oxygen, "S").ok).toBe(true);
    expect(checkReplaceAtom(builder.molecule, oxygen, "F").ok).toBe(false);
  });

  it("isn't offered for the same element", () => {
    expect(checkReplaceAtom(createMolecule("C"), 1, "C")).toEqual({
      ok: false,
      reason: "This is already carbon",
    });
  });

  it("can turn a hydrogen into a heavier atom", () => {
    const methane = new Builder("C").fill().molecule;
    const hydrogen = attachedHydrogens(methane, 1)[0]!;
    const { molecule } = replaceAtom(methane, hydrogen, "Cl");

    expect(elementCounts(molecule)).toEqual({ C: 1, H: 3, Cl: 1 });
  });
});

describe("attachMolecule", () => {
  it("bonds a free slot on each side with a single bond", () => {
    const ethane = chain(2).builder.molecule;
    const water = renumber(createMolecule("O"), ethane.nextId);
    const oxygen = water.atoms[0]!.id;
    const { molecule, removed } = attachMolecule(ethane, 2, water, oxygen);

    expect(removed).toEqual([]);
    expect(bondBetween(molecule, 2, oxygen)?.order).toBe(1);
    expect(elementCounts(molecule)).toEqual({ C: 2, O: 1 });
    expect(molecule.nextId).toBeGreaterThan(
      Math.max(...molecule.bonds.map((b) => b.id)),
    );
  });

  it("swaps out a hydrogen on a full atom at either end", () => {
    const methane = new Builder("C").fill().molecule;
    const methanol = new Builder("C");
    methanol.add(1, "O");
    const incoming = renumber(methanol.fill().molecule, methane.nextId);
    const carbon = incoming.atoms.find((a) => a.element === "C")!.id;
    const { molecule, removed } = attachMolecule(methane, 1, incoming, carbon);

    expect(removed).toHaveLength(2);
    // Ethanol: C2H6O
    expect(elementCounts(molecule)).toEqual({ C: 2, H: 6, O: 1 });
    expect(freeSlots(molecule, 1)).toBe(0);
  });

  it("refuses atoms with nothing to give", () => {
    const methane = new Builder("C").fill().molecule;
    const hydrogen = attachedHydrogens(methane, 1)[0]!;

    expect(checkAttach(methane, hydrogen)).toEqual({
      ok: false,
      reason: "Hydrogen has no free slots or hydrogens to swap",
    });
    expect(checkAttach(methane, 1).ok).toBe(true);
  });

  it("rejects an incoming molecule that reuses ids", () => {
    const ethane = chain(2).builder.molecule;
    expect(() => attachMolecule(ethane, 1, createMolecule("O"), 1)).toThrow(
      EditError,
    );
  });
});

describe("connectAtoms", () => {
  it("closes a chain into a ring with a single bond", () => {
    const { builder, ids } = chain(3);
    const [first, , last] = ids as [number, number, number];
    const { molecule, removed } = connectAtoms(builder.molecule, first, last);

    expect(removed).toEqual([]);
    expect(bondBetween(molecule, first, last)?.order).toBe(1);
    // Cyclopropane once filled
    expect(elementCounts(fillHydrogens(molecule).molecule)).toEqual({
      C: 3,
      H: 6,
    });
  });

  it("swaps out a hydrogen on a full atom", () => {
    const { builder, ids } = chain(3);
    const filled = builder.fill().molecule;
    const [first, , last] = ids as [number, number, number];
    const { molecule, removed } = connectAtoms(filled, first, last);

    expect(removed).toHaveLength(2);
    expect(elementCounts(molecule)).toEqual({ C: 3, H: 6 });
    expect(freeSlots(molecule, first)).toBe(0);
  });

  it("refuses the same atom, bonded pairs, and atoms with no room", () => {
    const { builder, ids } = chain(2);
    const [a, b] = ids as [number, number];
    const water = builder.add(b, "O");
    builder.add(water, "H");
    const molecule = builder.molecule;
    const hydrogen = attachedHydrogens(molecule, water)[0]!;

    expect(checkConnect(molecule, a, a).ok).toBe(false);
    expect(checkConnect(molecule, a, b)).toMatchObject({ ok: false });
    expect(checkConnect(molecule, a, hydrogen)).toEqual({
      ok: false,
      reason: "Hydrogen has no free slots or hydrogens to swap",
    });
    expect(() => connectAtoms(molecule, a, b)).toThrow(EditError);
  });

  it("lists the atoms an atom could bond to", () => {
    const { builder, ids } = chain(4);
    const [c1, c2, c3, c4] = ids as [number, number, number, number];

    expect(connectableAtoms(builder.molecule, c1)).toEqual([c3, c4]);
    expect(connectableAtoms(builder.molecule, c2)).toEqual([c4]);
  });
});

describe("removeBond", () => {
  it("opens a ring back into a chain", () => {
    const { builder, ids } = chain(3);
    const [first, , last] = ids as [number, number, number];
    const ring = connectAtoms(builder.molecule, first, last).molecule;
    const bondId = bondBetween(ring, first, last)!.id;

    const { molecule, added } = removeBond(ring, bondId);

    expect(added).toEqual([]);
    expect(bondBetween(molecule, first, last)).toBeUndefined();
    expect(molecule.bonds).toHaveLength(2);
  });

  it("gives a hydrogen back to ends that carry hydrogens", () => {
    const { builder, ids } = chain(3);
    const [first, , last] = ids as [number, number, number];
    const filled = builder.fill().molecule;
    const ring = connectAtoms(filled, first, last).molecule;

    const { molecule, added } = removeBond(
      ring,
      bondBetween(ring, first, last)!.id,
    );

    expect(added).toHaveLength(2);
    // Propane again
    expect(elementCounts(molecule)).toEqual({ C: 3, H: 8 });
    expect(freeSlots(molecule, first)).toBe(0);
  });

  it("refuses bonds that would split the molecule", () => {
    const { builder, ids } = chain(2);
    const bondId = bond(builder.molecule, ids[0]!, ids[1]!);

    expect(checkRemoveBond(builder.molecule, bondId)).toEqual({
      ok: false,
      reason:
        "Only bonds in a ring can be removed; this would split the molecule",
    });
    expect(() => removeBond(builder.molecule, bondId)).toThrow(EditError);
  });

  it("allows any bond in a ring, but not the bond to it", () => {
    const { molecule, atomIds } = addRing(
      new Builder("C").molecule,
      1,
      "cyclohexane",
    );
    const first = atomIds[0]!;
    const ringBonds = molecule.bonds.filter((b) => b.a !== 1 && b.b !== 1);

    expect(ringBonds).toHaveLength(6);
    for (const ringBond of ringBonds) {
      expect(checkRemoveBond(molecule, ringBond.id).ok).toBe(true);
    }
    expect(checkRemoveBond(molecule, bond(molecule, 1, first)).ok).toBe(false);
  });
});
