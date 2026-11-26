import { describe, expect, it } from "vitest";
import { besideLayout, type Layout } from "../../../src/core/layout/layout";

describe("besideLayout", () => {
  const base: Layout = new Map([
    [1, { x: -1, y: 0, z: 0 }],
    [2, { x: 1, y: 0, z: 0 }],
  ]);
  const extra: Layout = new Map([
    [10, { x: 0, y: 5, z: 0 }],
    [11, { x: 2, y: 5, z: 0 }],
  ]);

  it("puts the extra layout to the right, level, with a gap", () => {
    const combined = besideLayout(base, extra);
    const a2 = combined.get(2)!;
    const b10 = combined.get(10)!;

    expect(b10.x - a2.x).toBeCloseTo(2.5);
    expect(b10.y).toBeCloseTo(a2.y);
    expect(combined.size).toBe(4);
  });

  it("centres the pair on the origin", () => {
    const xs = [...besideLayout(base, extra).values()].map((p) => p.x);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0);
  });
});
