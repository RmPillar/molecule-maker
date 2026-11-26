import { describe, expect, it } from "vitest";
import {
  fileNameFor,
  parseMoleculeFile,
  renumber,
  serialise,
} from "../../src/core/serialise";
import { createMolecule } from "../../src/core/molecule";
import { DEMOS } from "../../src/dev/demos";
import { iupacName } from "../../src/core/naming/namer";

const valid = () =>
  JSON.parse(serialise(DEMOS.propan2ol!(), { name: "propan-2-ol" }));
const parse = (data: unknown) => parseMoleculeFile(JSON.stringify(data));
const errorOf = (data: unknown) => {
  const result = parse(data);
  return result.ok ? null : result.error;
};

describe("serialise / parseMoleculeFile", () => {
  it("round-trips a molecule", () => {
    const molecule = DEMOS.rings!();
    const result = parseMoleculeFile(serialise(molecule));

    expect(result).toEqual({ ok: true, molecule });
  });

  it("records the format, version, name and time", () => {
    const data = JSON.parse(
      serialise(DEMOS.propan2ol!(), {
        name: "propan-2-ol",
        now: new Date("2026-01-02T03:04:05Z"),
      }),
    );

    expect(data).toMatchObject({
      format: "molecule-maker",
      version: 2,
      name: "propan-2-ol",
      savedAt: "2026-01-02T03:04:05.000Z",
    });
  });

  it("rejects files that aren't ours", () => {
    expect(parseMoleculeFile("not json")).toEqual({
      ok: false,
      error: "This file isn't valid JSON.",
    });
    expect(errorOf({ hello: "world" })).toBe(
      "This isn't a Molecule Maker file.",
    );
    expect(errorOf([])).toBe("This isn't a Molecule Maker file.");
  });

  it("rejects newer versions", () => {
    expect(errorOf({ ...valid(), version: 3 })).toMatch(/newer version/);
  });

  it("rejects empty or missing molecules", () => {
    expect(errorOf({ ...valid(), molecule: undefined })).toMatch(/no molecule/);
    expect(errorOf({ ...valid(), molecule: { atoms: [], bonds: [] } })).toMatch(
      /empty/,
    );
  });

  it("rejects unknown elements and bad ids", () => {
    const data = valid();
    data.molecule.atoms[0].element = "Xe";
    expect(errorOf(data)).toMatch(/element the editor doesn't support \(Xe\)/);

    const repeated = valid();
    repeated.molecule.atoms[1].id = repeated.molecule.atoms[0].id;
    expect(errorOf(repeated)).toMatch(/repeated id/);

    const clash = valid();
    clash.molecule.bonds[0].id = clash.molecule.atoms[0].id;
    expect(errorOf(clash)).toMatch(/bond with a missing or repeated id/);
  });

  it("rejects broken bonds", () => {
    const dangling = valid();
    dangling.molecule.bonds[0].b = 9999;
    expect(errorOf(dangling)).toMatch(/doesn't join two of its atoms/);

    const quadruple = valid();
    quadruple.molecule.bonds[0].order = 4;
    expect(errorOf(quadruple)).toMatch(/single, double or triple/);

    const duplicate = valid();
    duplicate.molecule.bonds.push({ ...duplicate.molecule.bonds[0], id: 9999 });
    expect(errorOf(duplicate)).toMatch(/same two atoms twice/);
  });

  it("rejects atoms with too many bonds", () => {
    const data = valid();
    const firstBond = data.molecule.bonds[0];
    firstBond.order = 3; // C–C triple on an already-full carbon
    expect(errorOf(data)).toMatch(
      /carbon atom in this file has too many bonds/,
    );
  });

  it("rejects more than one separate molecule", () => {
    const data = valid();
    data.molecule.atoms.push({ id: 9999, element: "C" });
    expect(errorOf(data)).toMatch(/more than one separate molecule/);
  });

  it("sets nextId past every atom and bond", () => {
    const result = parse(valid());
    const ids = result.ok
      ? [
          ...result.molecule.atoms.map((a) => a.id),
          ...result.molecule.bonds.map((b) => b.id),
        ]
      : [];

    expect(result.ok && result.molecule.nextId).toBe(Math.max(...ids) + 1);
  });
});

describe("renumber", () => {
  it("gives fresh ids but keeps the structure", () => {
    const molecule = DEMOS.rings!();
    const renumbered = renumber(molecule, 500);

    expect(Math.min(...renumbered.atoms.map((a) => a.id))).toBe(500);
    expect(renumbered.atoms.map((a) => a.element)).toEqual(
      molecule.atoms.map((a) => a.element),
    );
    expect(iupacName(renumbered)).toBe(iupacName(molecule));
    expect(renumbered.nextId).toBe(
      500 + molecule.atoms.length + molecule.bonds.length,
    );
  });
});

describe("fileNameFor", () => {
  it("makes a safe file name from the molecule name", () => {
    expect(fileNameFor("propan-2-ol")).toBe("propan-2-ol.molecule.json");
    expect(fileNameFor("2-[(propan-2-yl)oxy]propane")).toBe(
      "2-propan-2-yl-oxy-propane.molecule.json",
    );
    expect(fileNameFor("ethane-1,2-diol")).toBe(
      "ethane-1,2-diol.molecule.json",
    );
    expect(fileNameFor(null)).toBe("molecule.molecule.json");
  });
});

describe("stereo (version 2)", () => {
  it("round-trips stereocentres and double bond configurations", () => {
    const butenol = {
      atoms: [
        { id: 1, element: "C" },
        { id: 2, element: "C", parity: "cw" },
        { id: 3, element: "O" },
        { id: 4, element: "C" },
        { id: 5, element: "C" },
        { id: 6, element: "C" },
      ],
      bonds: [
        { id: 7, a: 1, b: 2, order: 1 },
        { id: 8, a: 2, b: 3, order: 1 },
        { id: 9, a: 2, b: 4, order: 1 },
        { id: 10, a: 4, b: 5, order: 2, stereo: "trans" },
        { id: 11, a: 5, b: 6, order: 1 },
      ],
      nextId: 12,
    } as const;
    const result = parseMoleculeFile(serialise(butenol as never));

    expect(result.ok && result.molecule).toEqual(butenol);
  });

  it("opens version 1 files, which have no stereo", () => {
    const result = parseMoleculeFile(
      JSON.stringify({
        ...JSON.parse(serialise(createMolecule("C"))),
        version: 1,
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("rejects unknown stereo values and drops impossible ones", () => {
    const file = JSON.parse(serialise(createMolecule("C")));
    file.molecule.atoms[0].parity = "sideways";
    expect(parseMoleculeFile(JSON.stringify(file))).toMatchObject({
      ok: false,
    });

    // A lone carbon can't be a stereocentre
    file.molecule.atoms[0].parity = "cw";
    const result = parseMoleculeFile(JSON.stringify(file));
    expect(result.ok && result.molecule.atoms[0]).toEqual({
      id: 1,
      element: "C",
    });
  });
});
