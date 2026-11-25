import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { useMoleculeStore } from "../../src/stores/molecule";

describe("molecule store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("starts empty with nothing to undo", () => {
    const store = useMoleculeStore();

    expect(store.isEmpty).toBe(true);
    expect(store.canUndo).toBe(false);
    expect(store.canRedo).toBe(false);
  });

  it("records each edit as one undo step", () => {
    const store = useMoleculeStore();
    store.start("C");
    const o = store.addAtom(1, "O");
    store.fillHydrogens(); // methanol

    expect(store.molecule.atoms).toHaveLength(6);

    store.undo();
    expect(store.molecule.atoms).toHaveLength(2);
    store.undo();
    expect(store.molecule.atoms).toHaveLength(1);
    store.undo();
    expect(store.isEmpty).toBe(true);

    store.redo();
    store.redo();
    expect(store.molecule.atoms.map((a) => a.id)).toContain(o);
    expect(store.canRedo).toBe(true);
  });

  it("doesn't record an undo step when filling has nothing to do", () => {
    const store = useMoleculeStore();
    store.start("C");
    store.fillHydrogens();
    store.fillHydrogens();

    store.undo();
    expect(store.molecule.atoms).toHaveLength(1);
  });

  it("reports the removal plan and removes the chosen fragment", () => {
    const store = useMoleculeStore();
    store.start("C");
    const middle = store.addAtom(1, "C");
    const end = store.addAtom(middle, "Cl");

    const plan = store.planRemoval(middle);
    expect(plan.kind).toBe("choose");

    store.removeAtom(middle, end);
    expect(store.molecule.atoms).toEqual([{ id: end, element: "Cl" }]);
  });

  it("returns the hydrogens removed by a bond order change", () => {
    const store = useMoleculeStore();
    store.start("C");
    store.addAtom(1, "C");
    store.fillHydrogens();
    const bondId = store.molecule.bonds.find((b) => b.a === 1 && b.b !== 1)!.id;

    expect(store.setBondOrder(bondId, 2)).toHaveLength(2);
  });

  it("adds rings and clears as undoable steps", () => {
    const store = useMoleculeStore();
    store.start("C");
    expect(store.addRing(1, "benzene")).toHaveLength(6);

    store.clear();
    expect(store.isEmpty).toBe(true);

    store.undo();
    expect(store.molecule.atoms).toHaveLength(7);
  });

  it("resets to a molecule with a fresh history", () => {
    const store = useMoleculeStore();
    store.start("C");
    store.addAtom(1, "O");

    store.reset(createMolecule("N"));

    expect(store.molecule.atoms).toEqual([{ id: 1, element: "N" }]);
    expect(store.canUndo).toBe(false);
  });
});
