import { describe, expect, it } from "vitest";
import {
  ALL_ELEMENTS,
  allowedCharges,
  chargeLabel,
  defaultCharge,
  ELEMENTS,
  ELEMENT_ORDER,
  METAL_IONS,
  valenceFor,
} from "../../src/core/elements";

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

  it("lists every element exactly once, metals apart from the menu", () => {
    expect([...ALL_ELEMENTS].sort()).toEqual(Object.keys(ELEMENTS).sort());
    expect([...ELEMENT_ORDER, ...METAL_IONS].sort()).toEqual(
      [...ALL_ELEMENTS].sort(),
    );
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

describe("charges", () => {
  it("sets valence by charge, isoelectronically", () => {
    const table = (symbol: Parameters<typeof valenceFor>[0]) =>
      Object.fromEntries(
        allowedCharges(symbol).map((c) => [c, valenceFor(symbol, c)]),
      );

    expect(table("C")).toEqual({ [-1]: 3, 0: 4, 1: 3 });
    expect(table("N")).toEqual({ [-1]: 2, 0: 3, 1: 4 });
    expect(table("P")).toEqual({ [-1]: 2, 0: 3, 1: 4 });
    expect(table("O")).toEqual({ [-2]: 0, [-1]: 1, 0: 2, 1: 3 });
    expect(table("S")).toEqual({ [-2]: 0, [-1]: 1, 0: 2, 1: 3, 2: 4 });
    expect(table("Cl")).toEqual({ [-1]: 0, 0: 1 });
    expect(table("H")).toEqual({ [-1]: 0, 0: 1, 1: 0 });
  });

  it("gives metals one fixed charge and no bonds", () => {
    for (const metal of METAL_IONS) {
      expect(allowedCharges(metal)).toEqual([defaultCharge(metal)]);
      expect(valenceFor(metal, defaultCharge(metal))).toBe(0);
    }
    expect(defaultCharge("Na")).toBe(1);
    expect(defaultCharge("Mg")).toBe(2);
    expect(defaultCharge("C")).toBe(0);
  });

  it("has no bonds for a charge an element can't take", () => {
    expect(valenceFor("Cl", 1)).toBe(0);
  });

  it("labels charges as badges show them", () => {
    expect([2, 1, 0, -1, -2].map(chargeLabel)).toEqual([
      "2+",
      "+",
      "",
      "−",
      "2−",
    ]);
  });
});
