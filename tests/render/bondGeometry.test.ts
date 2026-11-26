import { describe, expect, it } from "vitest";
import {
  bondCylinders,
  MULTIPLE_RADIUS,
  SINGLE_RADIUS,
  STICK_BONDS,
  stickCylinders,
  STRAND_SPACING,
} from "../../src/render/bondGeometry";
import { distance, dot, normalize, sub, vec3 } from "../../src/core/layout/vec";

const a = vec3(0, 0, 0);
const b = vec3(1.5, 0, 0);

describe("bondCylinders", () => {
  it("draws a single bond as one cylinder between the atom centres", () => {
    expect(bondCylinders(a, b, 1)).toEqual([
      { start: a, end: b, radius: SINGLE_RADIUS },
    ]);
  });

  it("draws a double bond as two thinner strands in the neighbour's plane", () => {
    const cylinders = bondCylinders(a, b, 2, vec3(-1, 1, 0));

    expect(cylinders).toHaveLength(2);
    for (const c of cylinders) {
      expect(c.radius).toBe(MULTIPLE_RADIUS);
      expect(c.start.z).toBeCloseTo(0); // stays in the XY plane
    }
    expect(distance(cylinders[0]!.start, cylinders[1]!.start)).toBeCloseTo(
      STRAND_SPACING,
    );
  });

  it("draws a triple bond as three strands with one on the axis", () => {
    const cylinders = bondCylinders(a, b, 3, vec3(0, 0, 1));

    expect(cylinders).toHaveLength(3);
    expect(cylinders[1]!.start).toEqual(a);
    expect(cylinders[0]!.start.y).toBeCloseTo(0);
    expect(Math.abs(cylinders[0]!.start.z)).toBeCloseTo(STRAND_SPACING);
  });

  it("keeps strands parallel to the bond", () => {
    for (const c of bondCylinders(a, vec3(1, 1, 1), 2)) {
      const direction = normalize(sub(c.end, c.start));
      expect(dot(direction, normalize(vec3(1, 1, 1)))).toBeCloseTo(1);
    }
  });

  it("falls back to any perpendicular when the neighbour is in line", () => {
    const cylinders = bondCylinders(a, b, 2, vec3(-1.5, 0, 0));
    const offset = sub(cylinders[0]!.start, a);

    expect(dot(offset, vec3(1, 0, 0))).toBeCloseTo(0);
    expect(distance(cylinders[0]!.start, cylinders[1]!.start)).toBeCloseTo(
      STRAND_SPACING,
    );
  });
});

describe("stickCylinders", () => {
  const a = vec3(0, 0, 0);
  const b = vec3(1.5, 0, 0);

  it("draws a double bond as a full line and a shorter inner one", () => {
    const [main, inner] = stickCylinders(a, b, 2, undefined, vec3(0, 2, 0));

    expect(main).toEqual({ start: a, end: b, radius: STICK_BONDS.single });
    expect(inner!.start.y).toBeCloseTo(STICK_BONDS.spacing);
    expect(inner!.end.y).toBeCloseTo(STICK_BONDS.spacing);
    expect(inner!.start.x).toBeGreaterThan(0);
    expect(inner!.end.x).toBeLessThan(1.5);
  });

  it("straddles the bond with no inside to draw towards", () => {
    const lines = stickCylinders(a, b, 2, vec3(0, 1, 0));

    expect(lines.map((l) => l.start.y)).toEqual([
      -STICK_BONDS.spacing / 2,
      STICK_BONDS.spacing / 2,
    ]);
    expect(lines.every((l) => l.radius === STICK_BONDS.multiple)).toBe(true);
  });
});
