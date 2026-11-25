import { describe, expect, it } from "vitest";
import { ELEMENTS, ELEMENT_ORDER } from "../../src/core/elements";

describe("elements", () => {
  it("uses the agreed bond slot counts", () => {
    const valences = Object.fromEntries(
      ELEMENT_ORDER.map((symbol) => [symbol, ELEMENTS[symbol].valence]),
    );

    expect(valences).toEqual({
      C: 4,
      H: 1,
      O: 2,
      N: 3,
      S: 2,
      P: 3,
      F: 1,
      Cl: 1,
      Br: 1,
      I: 1,
    });
  });

  it("lists every element exactly once in the menu order", () => {
    expect([...ELEMENT_ORDER].sort()).toEqual(Object.keys(ELEMENTS).sort());
  });

  it("keys each element by its own symbol", () => {
    for (const [symbol, info] of Object.entries(ELEMENTS)) {
      expect(info.symbol).toBe(symbol);
    }
  });

  it("makes hydrogen the smallest atom", () => {
    const radii = ELEMENT_ORDER.map(
      (symbol) => ELEMENTS[symbol].covalentRadius,
    );

    expect(Math.min(...radii)).toBe(ELEMENTS.H.covalentRadius);
  });
});
