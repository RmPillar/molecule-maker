// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as OCL from "openchemlib";
import { moleculeFromSmiles } from "../../../src/chem/chemistry";
import { iupacName } from "../../../src/core/naming/namer";
import { EMPTY_MOLECULE } from "../../../src/core/molecule";
import { Builder } from "../helpers";
import { NAME_FIXTURES, UNSUPPORTED_SMILES } from "./fixtures";

const nameOf = (smiles: string) => iupacName(moleculeFromSmiles(OCL, smiles));

describe("iupacName", () => {
  it.each(NAME_FIXTURES)("$smiles → $name", ({ smiles, name }) => {
    expect(nameOf(smiles)).toBe(name);
  });

  it.each(UNSUPPORTED_SMILES)("returns null for %s", (smiles) => {
    expect(nameOf(smiles)).toBeNull();
  });

  it("returns null for an empty molecule", () => {
    expect(iupacName(EMPTY_MOLECULE)).toBeNull();
  });

  it("treats empty slots and explicit hydrogens the same", () => {
    const bare = new Builder("C");
    bare.add(bare.add(1), "O");

    expect(iupacName(bare.molecule)).toBe("ethanol");
    expect(iupacName(bare.fill().molecule)).toBe("ethanol");
  });

  it("doesn't depend on the order atoms were added", () => {
    // 2-methylbutane built from the branch end
    const b = new Builder("C");
    const c2 = b.add(1);
    b.add(c2);
    b.add(b.add(c2));

    expect(iupacName(b.molecule)).toBe("2-methylbutane");
  });
});
