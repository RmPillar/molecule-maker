import { describe, expect, it } from "vitest";
import {
  alignFlat,
  alignTo,
  largestEigenvector,
} from "../../../src/core/layout/align";
import { centroid, type Layout } from "../../../src/core/layout/layout";
import { layoutSimple } from "../../../src/core/layout/simple";
import { add, distance, vec3, type Vec3 } from "../../../src/core/layout/vec";
import { DEMOS } from "../../../src/dev/demos";

// Rotation about an arbitrary axis (Rodrigues)
function rotation(axis: Vec3, angle: number) {
  const len = Math.hypot(axis.x, axis.y, axis.z);
  const [kx, ky, kz] = [axis.x / len, axis.y / len, axis.z / len];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return (p: Vec3): Vec3 => {
    const dot = kx * p.x + ky * p.y + kz * p.z;
    return vec3(
      p.x * c + (ky * p.z - kz * p.y) * s + kx * dot * (1 - c),
      p.y * c + (kz * p.x - kx * p.z) * s + ky * dot * (1 - c),
      p.z * c + (kx * p.y - ky * p.x) * s + kz * dot * (1 - c),
    );
  };
}

function transform(layout: Layout, f: (p: Vec3) => Vec3): Layout {
  return new Map([...layout].map(([id, p]) => [id, f(p)]));
}

describe("alignTo", () => {
  const reference = layoutSimple(DEMOS.rings!());

  it("undoes an arbitrary rotation and translation", () => {
    const rotate = rotation(vec3(1, 2, -0.5), 2.1);
    const moved = transform(reference, (p) => add(rotate(p), vec3(5, -3, 8)));

    const aligned = alignTo(moved, reference);

    for (const [id, p] of aligned) {
      expect(distance(p, reference.get(id)!)).toBeLessThan(1e-6);
    }
  });

  it("aligns on shared atoms only and keeps the rest", () => {
    const rotate = rotation(vec3(0, 0, 1), 1);
    const moved = transform(reference, rotate);
    moved.set(9999, vec3(100, 0, 0));

    const aligned = alignTo(moved, reference);

    expect(aligned.size).toBe(reference.size + 1);
    expect(aligned.has(9999)).toBe(true);
  });

  it("only centres when fewer than three atoms are shared", () => {
    const layout: Layout = new Map([
      [1, vec3(10, 0, 0)],
      [2, vec3(12, 0, 0)],
    ]);

    const aligned = alignTo(layout, new Map([[1, vec3(0, 0, 0)]]));

    expect(centroid(aligned.values())).toEqual(vec3(0, 0, 0));
    expect(aligned.get(2)!.x - aligned.get(1)!.x).toBeCloseTo(2);
  });
});

describe("alignFlat", () => {
  const flat = transform(layoutSimple(DEMOS.rings!()), (p) =>
    vec3(p.x, p.y, 0),
  );

  it("undoes a turn in the plane and a move", () => {
    const turn = rotation(vec3(0, 0, 1), 2.4);
    const moved = transform(flat, (p) => add(turn(p), vec3(4, -1, 0)));

    const aligned = alignFlat(moved, flat);

    for (const [id, p] of aligned) {
      expect(distance(p, flat.get(id)!)).toBeLessThan(1e-6);
    }
  });

  it("undoes a mirror image, staying in the plane", () => {
    const turn = rotation(vec3(0, 0, 1), 0.7);
    const mirrored = transform(flat, (p) => turn(vec3(-p.x, p.y, 0)));

    const aligned = alignFlat(mirrored, flat);

    for (const [id, p] of aligned) {
      expect(p.z).toBe(0);
      expect(distance(p, flat.get(id)!)).toBeLessThan(1e-6);
    }
  });
});

describe("largestEigenvector", () => {
  it("finds the dominant eigenvector of a symmetric matrix", () => {
    const v = largestEigenvector([
      [2, 1, 0, 0],
      [1, 2, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, -1],
    ]);

    expect(Math.abs(v[0]!)).toBeCloseTo(Math.SQRT1_2);
    expect(Math.abs(v[1]!)).toBeCloseTo(Math.SQRT1_2);
    expect(v[0]! * v[1]!).toBeGreaterThan(0);
  });
});
