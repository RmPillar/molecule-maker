import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useInfoStore } from "../../src/stores/info";
import { useMoleculeStore } from "../../src/stores/molecule";
import { Builder } from "../core/helpers";

describe("info store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("follows the molecule as it's edited", () => {
    const molecule = useMoleculeStore();
    const info = useInfoStore();
    molecule.start("C");

    expect(info.name).toBe("methane");
    expect(info.emptySlots).toBe(4);

    molecule.addAtom(1, "O");
    expect(info.name).toBe("methanol");
    expect(info.formula.map((p) => p.symbol + p.count)).toEqual([
      "C1",
      "H4",
      "O1",
    ]);
    expect(info.mass).toBeCloseTo(32.04, 2);
  });

  it("has no name for structures outside the namer's scope", () => {
    const molecule = useMoleculeStore();
    const info = useInfoStore();
    const b = new Builder("C");
    const c2 = b.add(1);
    const o = b.add(c2, "O");
    b.add(o); // ether oxygen…
    b.order(c2, b.add(c2, "O"), 2); // …next to C=O: an ester
    molecule.reset(b.molecule);

    expect(info.name).toBeNull();
    expect(info.formula.length).toBeGreaterThan(0);
  });
});
