import {
  ELEMENTS,
  chargeLabel,
  isAllowedCharge,
  type ElementSymbol,
} from "./elements";
import {
  chargeOf,
  freeSlots,
  type Atom,
  type Bond,
  type BondStereo,
  type Molecule,
  type Parity,
} from "./molecule";
import { carryStereo } from "./stereo";

export const FILE_FORMAT = "molecule-maker";
/**
 * 1: atoms and bonds. 2: adds optional stereo (`parity` on atoms, `stereo`
 * on bonds). 3: adds optional `charge` on atoms, and allows several separate
 * pieces (salts). Older versions still open.
 */
export const FILE_VERSION = 3;
/** Well beyond anything the editor is meant for; guards against junk files */
const MAX_ATOMS = 1000;

export interface MoleculeFile {
  readonly format: typeof FILE_FORMAT;
  readonly version: typeof FILE_VERSION;
  /** The molecule's name when saved, for people reading the file */
  readonly name?: string;
  readonly savedAt: string;
  readonly molecule: {
    readonly atoms: readonly Atom[];
    readonly bonds: readonly Bond[];
  };
}

export type ParseResult =
  | { readonly ok: true; readonly molecule: Molecule }
  | { readonly ok: false; readonly error: string };

export function serialise(
  molecule: Molecule,
  { name, now = new Date() }: { name?: string | null; now?: Date } = {},
): string {
  const file: MoleculeFile = {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    ...(name ? { name } : {}),
    savedAt: now.toISOString(),
    molecule: { atoms: molecule.atoms, bonds: molecule.bonds },
  };
  return JSON.stringify(file, null, 2);
}

/**
 * Reads a saved molecule, checking everything a hand-edited or corrupted
 * file could get wrong before it reaches the editor.
 */
export function parseMoleculeFile(text: string): ParseResult {
  const fail = (error: string): ParseResult => ({ ok: false, error });

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail("This file isn't valid JSON.");
  }
  if (!isRecord(data) || data.format !== FILE_FORMAT) {
    return fail("This isn't a Molecule Maker file.");
  }
  if (typeof data.version !== "number" || data.version > FILE_VERSION) {
    return fail("This file was saved by a newer version of Molecule Maker.");
  }
  if (data.version !== 1 && data.version !== 2 && data.version !== 3) {
    return fail("This file's version isn't supported.");
  }
  const hasStereo = data.version >= 2;
  const hasCharges = data.version >= 3;

  const body = data.molecule;
  if (
    !isRecord(body) ||
    !Array.isArray(body.atoms) ||
    !Array.isArray(body.bonds)
  ) {
    return fail("The file has no molecule in it.");
  }
  if (body.atoms.length === 0) {
    return fail("The molecule in this file is empty.");
  }
  if (body.atoms.length > MAX_ATOMS) {
    return fail(`Molecules are limited to ${MAX_ATOMS} atoms.`);
  }

  const ids = new Set<number>();
  const atoms: Atom[] = [];
  for (const atom of body.atoms) {
    if (!isRecord(atom) || !isId(atom.id) || ids.has(atom.id)) {
      return fail("The file has an atom with a missing or repeated id.");
    }
    if (typeof atom.element !== "string" || !(atom.element in ELEMENTS)) {
      return fail(
        `The file uses an element the editor doesn't support (${String(atom.element)}).`,
      );
    }
    if (
      hasStereo &&
      atom.parity !== undefined &&
      atom.parity !== "cw" &&
      atom.parity !== "ccw"
    ) {
      return fail("The file has an atom with an unknown stereo setting.");
    }
    const element = atom.element as ElementSymbol;
    const charge = hasCharges && atom.charge !== undefined ? atom.charge : 0;
    if (!Number.isInteger(charge)) {
      return fail("The file has an atom with an unreadable charge.");
    }
    if (!isAllowedCharge(element, charge as number)) {
      const name = ELEMENTS[element].name.toLowerCase();
      return fail(
        charge === 0
          ? `The file has a ${name} atom without its charge.`
          : `The file has a ${name} atom with a charge of ${chargeLabel(charge as number)}, which the editor doesn't support.`,
      );
    }
    ids.add(atom.id);
    atoms.push({
      id: atom.id,
      element,
      ...(hasStereo && atom.parity ? { parity: atom.parity as Parity } : {}),
      ...(charge !== 0 ? { charge: charge as number } : {}),
    });
  }

  const atomIds = new Set(ids);
  const pairs = new Set<string>();
  const bonds: Bond[] = [];
  for (const bond of body.bonds) {
    if (!isRecord(bond) || !isId(bond.id) || ids.has(bond.id)) {
      return fail("The file has a bond with a missing or repeated id.");
    }
    const { a, b, order } = bond;
    if (!isId(a) || !isId(b) || !atomIds.has(a) || !atomIds.has(b) || a === b) {
      return fail("The file has a bond that doesn't join two of its atoms.");
    }
    if (order !== 1 && order !== 2 && order !== 3) {
      return fail("The file has a bond that isn't single, double or triple.");
    }
    const pair = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (pairs.has(pair)) {
      return fail("The file bonds the same two atoms twice.");
    }
    if (
      hasStereo &&
      bond.stereo !== undefined &&
      bond.stereo !== "cis" &&
      bond.stereo !== "trans"
    ) {
      return fail("The file has a bond with an unknown stereo setting.");
    }
    ids.add(bond.id);
    pairs.add(pair);
    bonds.push({
      id: bond.id,
      a,
      b,
      order,
      ...(hasStereo && bond.stereo
        ? { stereo: bond.stereo as BondStereo }
        : {}),
    });
  }

  const read: Molecule = { atoms, bonds, nextId: Math.max(...ids) + 1 };
  // Stereo where the structure can't have it is quietly dropped
  const molecule = carryStereo(read, read);

  for (const atom of atoms) {
    if (freeSlots(molecule, atom.id) < 0) {
      const charge = chargeLabel(chargeOf(atom));
      return fail(
        `A ${ELEMENTS[atom.element].name.toLowerCase()}${charge ? ` ${charge}` : ""} atom in this file has too many bonds.`,
      );
    }
  }

  return { ok: true, molecule };
}

/**
 * Gives every atom and bond a new id from `firstId` upwards, keeping their
 * order. Used so a loaded molecule never shares ids with the one it replaces.
 */
export function renumber(molecule: Molecule, firstId: number): Molecule {
  const map = new Map<number, number>();
  let next = firstId;
  const atoms = molecule.atoms.map((atom) => {
    map.set(atom.id, next);
    return { ...atom, id: next++ };
  });
  const bonds = molecule.bonds.map((bond) => ({
    ...bond,
    id: next++,
    a: map.get(bond.a)!,
    b: map.get(bond.b)!,
  }));
  return { atoms, bonds, nextId: next };
}

/** Identifies a structure regardless of its ids (same atoms, bonds, order) */
export function structureKey(molecule: Molecule): string {
  const { atoms, bonds } = renumber(molecule, 1);
  return JSON.stringify({ atoms, bonds });
}

/** A file name from the molecule's name: "propan-2-ol.molecule.json" */
export function fileNameFor(name: string | null | undefined): string {
  const base = (name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9,-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "molecule"}.molecule.json`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}
