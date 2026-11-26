import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { bondBetween } from "../../src/core/molecule";
import { useInteractionStore } from "../../src/stores/interaction";
import { useMoleculeStore } from "../../src/stores/molecule";
import { Builder, elementCounts } from "../core/helpers";

describe("interaction store", () => {
  let molecule: ReturnType<typeof useMoleculeStore>;
  let interaction: ReturnType<typeof useInteractionStore>;

  beforeEach(() => {
    setActivePinia(createPinia());
    molecule = useMoleculeStore();
    interaction = useInteractionStore();
  });

  /** C1–C2–C3 propane skeleton with hydrogens filled */
  function propane() {
    const builder = new Builder("C");
    const c2 = builder.add(1);
    const c3 = builder.add(c2);
    molecule.reset(builder.fill().molecule);
    return { c1: 1, c2, c3 };
  }

  it("opens the atom menu on an atom and closes it on empty space", () => {
    propane();

    interaction.select({ kind: "atom", id: 1 }, 100, 200);
    expect(interaction.state).toEqual({
      kind: "atom",
      atomId: 1,
      x: 100,
      y: 200,
      panel: "actions",
    });
    expect(interaction.selected).toEqual({ kind: "atom", id: 1 });

    interaction.select(null, 0, 0);
    expect(interaction.state.kind).toBe("idle");
    expect(interaction.selected).toBeNull();
  });

  it("adds an atom from the add panel, then closes", () => {
    molecule.reset(new Builder("C").molecule);

    interaction.select({ kind: "atom", id: 1 }, 0, 0);
    interaction.showAddPanel();
    expect(interaction.state).toMatchObject({ panel: "add" });
    interaction.addAtom("O");

    expect(elementCounts(molecule.molecule)).toEqual({ C: 1, O: 1 });
    expect(interaction.state.kind).toBe("idle");
  });

  it("adds a ring from the add panel", () => {
    molecule.reset(new Builder("C").molecule);

    interaction.select({ kind: "atom", id: 1 }, 0, 0);
    interaction.addRing("benzene");

    expect(molecule.molecule.atoms).toHaveLength(7);
  });

  it("changes a bond order from the bond menu", () => {
    const { c2 } = propane();
    const bondId = bondBetween(molecule.molecule, 1, c2)!.id;

    interaction.select({ kind: "bond", id: bondId }, 0, 0);
    expect(interaction.selected).toEqual({ kind: "bond", id: bondId });
    interaction.setBondOrder(2);

    expect(bondBetween(molecule.molecule, 1, c2)!.order).toBe(2);
    expect(elementCounts(molecule.molecule)).toEqual({ C: 3, H: 6 }); // propene
    expect(interaction.state.kind).toBe("idle");
  });

  it("doesn't record an undo step when picking the current order", () => {
    const { c2 } = propane();
    const bondId = bondBetween(molecule.molecule, 1, c2)!.id;

    interaction.select({ kind: "bond", id: bondId }, 0, 0);
    interaction.setBondOrder(1);

    expect(molecule.canUndo).toBe(false);
  });

  it("removes a chain end straight away", () => {
    const { c3 } = propane();

    interaction.select({ kind: "atom", id: c3 }, 0, 0);
    interaction.removeAtom();

    expect(elementCounts(molecule.molecule)).toEqual({ C: 2, H: 5 });
    expect(interaction.state.kind).toBe("idle");
  });

  it("asks which side to keep, previews it on hover, and keeps the clicked piece", () => {
    const { c2, c3 } = propane();

    interaction.select({ kind: "atom", id: c2 }, 0, 0);
    interaction.removeAtom();
    expect(interaction.state.kind).toBe("choose");
    expect(interaction.fragmentPreview?.fragments).toHaveLength(2);
    expect(interaction.fragmentPreview?.removing).toHaveLength(3); // C2 and its two H
    expect(interaction.fragmentPreview?.active).toBeNull();

    interaction.hover({ kind: "atom", id: c3 });
    expect(interaction.fragmentPreview?.active).toBe(1);

    // Clicking a removed atom or empty space does nothing
    interaction.select({ kind: "atom", id: c2 }, 0, 0);
    interaction.select(null, 0, 0);
    expect(interaction.state.kind).toBe("choose");

    interaction.select({ kind: "atom", id: c3 }, 0, 0);
    expect(molecule.molecule.atoms.map((a) => a.id)).toContain(c3);
    expect(elementCounts(molecule.molecule)).toEqual({ C: 1, H: 3 });
    expect(interaction.state.kind).toBe("idle");
  });

  it("keeps a piece when one of its bonds is clicked", () => {
    const { c2, c3 } = propane();
    const hOnC3 = molecule.molecule.bonds.find(
      (b) => b.a === c3 && b.b !== c2,
    )!;

    interaction.select({ kind: "atom", id: c2 }, 0, 0);
    interaction.removeAtom();
    interaction.select({ kind: "bond", id: hOnC3.id }, 0, 0);

    expect(molecule.molecule.atoms.map((a) => a.id)).toContain(c3);
  });

  it("cancels choosing without changing the molecule", () => {
    const { c2 } = propane();
    const before = molecule.molecule;

    interaction.select({ kind: "atom", id: c2 }, 0, 0);
    interaction.removeAtom();
    interaction.cancel();

    expect(interaction.state.kind).toBe("idle");
    expect(molecule.molecule).toBe(before);
  });

  it("dismisses menus on drag, but not the choose step", () => {
    const { c2 } = propane();

    interaction.select({ kind: "atom", id: 1 }, 0, 0);
    interaction.dismissMenus();
    expect(interaction.state.kind).toBe("idle");

    interaction.select({ kind: "atom", id: c2 }, 0, 0);
    interaction.removeAtom();
    interaction.dismissMenus();
    expect(interaction.state.kind).toBe("choose");
  });

  it("closes menus on undo, redo and fill", () => {
    molecule.reset(new Builder("C").molecule);
    interaction.select({ kind: "atom", id: 1 }, 0, 0);
    interaction.addAtom("C");

    interaction.select({ kind: "atom", id: 1 }, 0, 0);
    interaction.undo();
    expect(interaction.state.kind).toBe("idle");
    expect(molecule.molecule.atoms).toHaveLength(1);

    interaction.select({ kind: "atom", id: 1 }, 0, 0);
    interaction.redo();
    expect(interaction.state.kind).toBe("idle");

    interaction.select({ kind: "atom", id: 1 }, 0, 0);
    interaction.fillHydrogens();
    expect(interaction.state.kind).toBe("idle");
    expect(elementCounts(molecule.molecule)).toEqual({ C: 2, H: 6 });
  });

  it("starts a new molecule from the empty state", () => {
    interaction.start("N");

    expect(molecule.molecule.atoms).toEqual([{ id: 1, element: "N" }]);
  });

  describe("attaching a molecule", () => {
    /** Methanol's skeleton, C1–O2, with ids that clash with ours */
    function methanol() {
      const builder = new Builder("C");
      builder.add(1, "O");
      return builder.molecule;
    }

    it("shows the molecule with fresh ids and waits for a click on it", () => {
      const { c3 } = propane();
      const before = molecule.molecule;
      interaction.startAttach(c3, methanol());

      const state = interaction.state;
      expect(state.kind).toBe("attach");
      if (state.kind !== "attach") return;
      const ids = state.incoming.atoms.map((atom) => atom.id);
      expect(Math.min(...ids)).toBeGreaterThanOrEqual(before.nextId);
      expect(state.eligible).toEqual(ids);
      expect(interaction.selected).toEqual({ kind: "atom", id: c3 });
      expect(molecule.molecule).toBe(before);

      // Clicks on the existing molecule do nothing
      interaction.select({ kind: "atom", id: 1 }, 0, 0);
      expect(interaction.state.kind).toBe("attach");

      const oxygen = state.incoming.atoms.find((a) => a.element === "O")!.id;
      interaction.select({ kind: "atom", id: oxygen }, 0, 0);
      expect(interaction.state.kind).toBe("idle");
      expect(bondBetween(molecule.molecule, c3, oxygen)).toBeDefined();
      // Propane's end carbon gave up a hydrogen for the new bond
      expect(elementCounts(molecule.molecule)).toEqual({ C: 4, H: 7, O: 1 });

      molecule.undo();
      expect(molecule.molecule).toBe(before);
    });

    it("attaches straight away when only one atom can bond", () => {
      propane();
      const water = new Builder("O").fill().molecule;
      interaction.startAttach(1, water);

      expect(interaction.state.kind).toBe("idle");
      expect(elementCounts(molecule.molecule)).toEqual({ C: 3, H: 8, O: 1 });
    });

    it("cancels without changing the molecule", () => {
      propane();
      const before = molecule.molecule;
      interaction.startAttach(1, methanol());
      interaction.cancel();

      expect(interaction.state.kind).toBe("idle");
      expect(interaction.incoming).toBeNull();
      expect(molecule.molecule).toBe(before);
    });
  });

  describe("bonding two atoms", () => {
    it("bonds the atom from the menu to the next eligible atom clicked", () => {
      const builder = new Builder("C");
      const c2 = builder.add(1);
      const c3 = builder.add(c2);
      molecule.reset(builder.molecule);
      const before = molecule.molecule;

      interaction.select({ kind: "atom", id: 1 }, 0, 0);
      interaction.startConnect();
      expect(interaction.state).toMatchObject({
        kind: "connect",
        atomId: 1,
        eligible: [c3],
      });
      expect(interaction.attachPreview).toEqual({
        anchor: 1,
        incoming: [],
        eligible: [c3],
      });

      // Already bonded, so nothing happens
      interaction.select({ kind: "atom", id: c2 }, 0, 0);
      expect(interaction.state.kind).toBe("connect");

      interaction.select({ kind: "atom", id: c3 }, 0, 0);
      expect(interaction.state.kind).toBe("idle");
      expect(bondBetween(molecule.molecule, 1, c3)).toBeDefined();

      molecule.undo();
      expect(molecule.molecule).toBe(before);
    });

    it("cancels without changing anything", () => {
      const { c1 } = propane();
      const before = molecule.molecule;
      interaction.select({ kind: "atom", id: c1 }, 0, 0);
      interaction.startConnect();
      interaction.cancel();

      expect(interaction.state.kind).toBe("idle");
      expect(molecule.molecule).toBe(before);
    });
  });

  it("sets an atom's charge from its menu as one undo step, keeping it open", () => {
    molecule.reset(new Builder("N").fill().molecule);
    interaction.select({ kind: "atom", id: 1 }, 0, 0);

    interaction.setCharge(1);

    expect(molecule.molecule.atoms[0]!.charge).toBe(1);
    expect(interaction.state.kind).toBe("atom");
    molecule.undo();
    expect(molecule.molecule.atoms[0]!.charge).toBeUndefined();
  });
});
