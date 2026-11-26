import { describe, expect, it } from "vitest";
import { matchesName } from "../../src/ui/search";

describe("matchesName", () => {
  it("matches part of a name, ignoring case and accents", () => {
    expect(matchesName("Glucose", "gluc")).toBe(true);
    expect(matchesName("Ethanoic acid", "ACID")).toBe(true);
    expect(matchesName("Café molecule", "cafe")).toBe(true);
    expect(matchesName("Benzene", "zz")).toBe(false);
  });

  it("matches everything for an empty or blank search", () => {
    expect(matchesName("Methane", "")).toBe(true);
    expect(matchesName("Methane", "   ")).toBe(true);
  });
});
