import { describe, expect, it } from "vitest";
import {
  connectedComponents,
  removalFragments,
} from "../../src/core/fragments";
import { chain } from "./helpers";

describe("connectedComponents", () => {
  it("returns one component for a connected molecule", () => {
    const { builder, ids } = chain(4);

    expect(connectedComponents(builder.molecule)).toEqual([ids]);
  });

  it("splits around excluded atoms, ordered by smallest id", () => {
    const { builder, ids } = chain(5);
    const [a, b, c, d, e] = ids as [number, number, number, number, number];

    expect(connectedComponents(builder.molecule, new Set([c]))).toEqual([
      [a, b],
      [d, e],
    ]);
  });
});

describe("removalFragments", () => {
  it("separates lone hydrogens from real fragments", () => {
    const { builder, ids } = chain(3);
    builder.fill();

    const { fragments, orphanedHydrogens } = removalFragments(
      builder.molecule,
      ids[1]!,
    );

    expect(fragments).toHaveLength(2);
    expect(orphanedHydrogens).toHaveLength(2);
  });
});
