import { describe, expect, it } from "vitest";
import {
  atomMenu,
  bondMenu,
  elementOptions,
  fillableSlots,
} from "../../src/core/menus";
import { connectAtoms } from "../../src/core/edits";
import { createMolecule } from "../../src/core/molecule";
import { bond, Builder, chain } from "./helpers";

describe("atomMenu", () => {
  it("describes the atom and its bond slots", () => {
    const builder = new Builder("C");
    const o = builder.add(1, "O");
    builder.order(1, o, 2);

    const menu = atomMenu(builder.molecule, 1);

    expect(menu).toMatchObject({
      element: "C",
      name: "Carbon",
      usedSlots: 2,
      valence: 4,
    });
    expect(menu.add.ok).toBe(true);
    expect(menu.elements.map((e) => e.symbol)).toEqual([
      "C",
      "H",
      "O",
      "N",
      "S",
      "P",
      "F",
      "Cl",
      "Br",
      "I",
    ]);
    expect(menu.elements.every((e) => e.availability.ok)).toBe(true);
    expect(menu.rings.map((r) => [r.kind, r.size, r.aromatic])).toEqual([
      ["cyclopropane", 3, false],
      ["cyclobutane", 4, false],
      ["cyclopentane", 5, false],
      ["cyclohexane", 6, false],
      ["benzene", 6, true],
    ]);
  });

  it("greys out every element and ring when the atom is full", () => {
    const builder = new Builder("C").fill();

    const menu = atomMenu(builder.molecule, 1);

    expect(menu.add).toEqual({
      ok: false,
      reason: "Carbon has no free bond slots",
    });
    expect(menu.elements.some((e) => e.availability.ok)).toBe(false);
    expect(menu.rings.some((r) => r.availability.ok)).toBe(false);
  });
});

describe("bondMenu", () => {
  it("marks the current order and how many H each option removes", () => {
    const { builder, ids } = chain(2);
    builder.fill();

    const menu = bondMenu(
      builder.molecule,
      bond(builder.molecule, ids[0]!, ids[1]!),
    );

    expect(menu.label).toBe("C–C");
    expect(menu.orderName).toBe("Single");
    expect(
      menu.options.map((o) => [
        o.order,
        o.current,
        o.availability.ok,
        o.removesHydrogens,
      ]),
    ).toEqual([
      [1, true, true, 0],
      [2, false, true, 2],
      [3, false, true, 4],
    ]);
  });

  it("explains why an order is unavailable", () => {
    const builder = new Builder("C");
    const o = builder.add(1, "O");

    const triple = bondMenu(builder.molecule, bond(builder.molecule, 1, o))
      .options[2]!;

    expect(triple.availability).toEqual({
      ok: false,
      reason: "Oxygen can only form 2 bonds",
    });
    expect(triple.removesHydrogens).toBe(0);
  });

  it("doesn't preview removals when lowering an order", () => {
    const { builder, ids } = chain(2);
    builder.order(ids[0]!, ids[1]!, 3).fill();

    const menu = bondMenu(
      builder.molecule,
      bond(builder.molecule, ids[0]!, ids[1]!),
    );

    expect(menu.options.map((o) => o.removesHydrogens)).toEqual([0, 0, 0]);
  });

  it("only offers removal for ring bonds", () => {
    const { builder, ids } = chain(3);
    const [first, second, last] = ids as [number, number, number];

    expect(
      bondMenu(builder.molecule, bond(builder.molecule, first, second)).remove
        .ok,
    ).toBe(false);

    const ring = connectAtoms(builder.molecule, first, last).molecule;
    expect(bondMenu(ring, bond(ring, first, second)).remove.ok).toBe(true);
  });
});

describe("elementOptions", () => {
  it("defaults to every element being available", () => {
    expect(elementOptions().every((o) => o.availability.ok)).toBe(true);
  });
});

describe("fillableSlots", () => {
  it("counts empty slots on non-hydrogen atoms only", () => {
    const builder = new Builder("C");
    builder.add(1, "O");

    expect(fillableSlots(builder.molecule)).toBe(4);
    expect(fillableSlots(createMolecule("H"))).toBe(0);
    expect(fillableSlots(builder.fill().molecule)).toBe(0);
  });
});
