import { describe, expect, it } from "vitest";
import type { Layout } from "../../src/core/layout/layout";
import { vec3 } from "../../src/core/layout/vec";
import { bondLengths, formatLength } from "../../src/render/measure";
import { Builder } from "../core/helpers";

describe("bond lengths", () => {
  // C1–C2=O3
  const b = new Builder("C");
  const c2 = b.add(1);
  const o = b.add(c2, "O");
  const molecule = b.order(c2, o, 2).molecule;

  it("measures each bond between its atoms' positions", () => {
    const layout: Layout = new Map([
      [1, vec3(0, 0, 0)],
      [c2, vec3(1.54, 0, 0)],
      [o, vec3(1.54, 1.2, 0)],
    ]);

    const lengths = [...bondLengths(molecule, layout).values()];

    expect(lengths).toHaveLength(2);
    expect(lengths[0]).toBeCloseTo(1.54);
    expect(lengths[1]).toBeCloseTo(1.2);
  });

  it("leaves out bonds with an unplaced end", () => {
    const layout: Layout = new Map([
      [1, vec3(0, 0, 0)],
      [c2, vec3(1.54, 0, 0)],
    ]);

    expect(bondLengths(molecule, layout).size).toBe(1);
  });

  it("labels lengths in ångströms to two places", () => {
    expect(formatLength(1.5349)).toBe("1.53 Å");
    expect(formatLength(1)).toBe("1.00 Å");
  });
});
