import type * as OCLModule from "openchemlib";
import type { ElementSymbol } from "../core/elements";
import type { Layout } from "../core/layout/layout";
import { vec3 } from "../core/layout/vec";
import type { Atom, Bond, BondOrder, Molecule } from "../core/molecule";

// Pure functions over an OpenChemLib instance, shared by the worker and tests

export type OCL = typeof OCLModule;

const ATOMIC_NUMBERS: Record<ElementSymbol, number> = {
  H: 1,
  C: 6,
  N: 7,
  O: 8,
  F: 9,
  P: 15,
  S: 16,
  Cl: 17,
  Br: 35,
  I: 53,
};

const ELEMENT_BY_NUMBER = new Map(
  Object.entries(ATOMIC_NUMBERS).map(([symbol, number]) => [
    number,
    symbol as ElementSymbol,
  ]),
);

// Fixed seed so the same molecule always gets the same shape
const CONFORMER_SEED = 42;

/**
 * Converts to an OpenChemLib molecule. Each atom's map number is its index
 * + 1, which survives OCL's internal reordering (it moves hydrogens last).
 * Empty slots become implicit hydrogens.
 */
export function toOclMolecule(
  ocl: OCL,
  molecule: Molecule,
): OCLModule.Molecule {
  const mol = new ocl.Molecule(molecule.atoms.length, molecule.bonds.length);
  const indexOf = new Map<number, number>();

  molecule.atoms.forEach((atom, i) => {
    const index = mol.addAtom(ATOMIC_NUMBERS[atom.element]);
    mol.setAtomMapNo(index, i + 1, false);
    indexOf.set(atom.id, index);
  });
  for (const bond of molecule.bonds) {
    const index = mol.addBond(indexOf.get(bond.a)!, indexOf.get(bond.b)!);
    mol.setBondOrder(index, bond.order);
  }

  return mol;
}

/** A 2D structure drawing, sized to the molecule at its natural scale */
export interface StructureDiagram {
  /** SVG markup with a viewBox but no fixed size, so it can be scaled */
  readonly svg: string;
  /** Natural size in CSS pixels */
  readonly width: number;
  readonly height: number;
}

let diagramCount = 0;

/**
 * A skeletal-formula drawing of the molecule (carbons as corners, hydrogens
 * implied), laid out by OpenChemLib. Black lines and labels become
 * `currentColor` so the drawing follows the theme's text colour.
 */
export function structureDiagram(
  ocl: OCL,
  molecule: Molecule,
): StructureDiagram | null {
  if (molecule.atoms.length === 0) {
    return null;
  }
  const mol = toOclMolecule(ocl, molecule);
  mol.removeExplicitHydrogens();
  mol.inventCoordinates();

  // Each drawing scopes its styles by id, so ids must differ on one page
  const id = `structure-${++diagramCount}`;
  const raw = mol.toSVG(400, 400, id, {
    autoCrop: true,
    autoCropMargin: 8,
    suppressChiralText: true,
    noStereoProblem: true,
  });

  const size = raw.match(/width="([\d.]+)px" height="([\d.]+)px"/);
  const svg = raw
    // Drop the fixed size; the viewBox keeps the proportions
    .replace(/ width="[\d.]+px" height="[\d.]+px"/, "")
    // Invisible hit areas for interactive editors; not needed here
    .replace(/\n\s*<(line|circle)[^>]*class="event"[^>]*\/>/g, "")
    .replaceAll("rgb(0,0,0)", "currentColor");

  return {
    svg,
    width: size ? Number(size[1]) : 100,
    height: size ? Number(size[2]) : 100,
  };
}

/** Canonical SMILES, with empty slots read as hydrogens */
export function canonicalSmiles(ocl: OCL, molecule: Molecule): string {
  if (molecule.atoms.length === 0) {
    return "";
  }
  return toOclMolecule(ocl, molecule).toIsomericSmiles();
}

/**
 * Realistic 3D positions: OpenChemLib builds a likely conformer (filling
 * empty slots with temporary hydrogens), then MMFF94s minimises its energy.
 * Only the molecule's own atoms are returned. Null if no conformer is found.
 */
export function realisticLayout(ocl: OCL, molecule: Molecule): Layout | null {
  if (molecule.atoms.length === 0) {
    return new Map();
  }

  const generator = new ocl.ConformerGenerator(CONFORMER_SEED);
  const conformer = generator.getOneConformerAsMolecule(
    toOclMolecule(ocl, molecule),
  );
  if (!conformer) {
    return null;
  }

  const forceField = new ocl.ForceFieldMMFF94(conformer, "MMFF94s");
  forceField.minimise();

  const layout: Layout = new Map();
  for (let i = 0; i < conformer.getAllAtoms(); i++) {
    const mapNo = conformer.getAtomMapNo(i);
    const atom = molecule.atoms[mapNo - 1];
    if (mapNo > 0 && atom) {
      layout.set(
        atom.id,
        vec3(
          conformer.getAtomX(i),
          conformer.getAtomY(i),
          conformer.getAtomZ(i),
        ),
      );
    }
  }

  return layout.size === molecule.atoms.length ? layout : null;
}

/**
 * Converts an OpenChemLib molecule (e.g. parsed from SMILES) into ours.
 * Aromatic rings arrive in a Kekulé form. Implicit hydrogens stay implicit,
 * as empty slots. Throws for elements or charges the editor can't represent.
 */
export function fromOclMolecule(mol: OCLModule.Molecule): Molecule {
  const atoms: Atom[] = [];
  for (let i = 0; i < mol.getAllAtoms(); i++) {
    const element = ELEMENT_BY_NUMBER.get(mol.getAtomicNo(i));
    if (!element || mol.getAtomCharge(i) !== 0) {
      throw new Error(`Unsupported atom ${mol.getAtomLabel(i)}`);
    }
    atoms.push({ id: i + 1, element });
  }

  let nextId = atoms.length + 1;
  const bonds: Bond[] = [];
  for (let b = 0; b < mol.getAllBonds(); b++) {
    const order = mol.getBondOrder(b);
    if (order < 1 || order > 3) {
      throw new Error(`Unsupported bond order ${order}`);
    }
    bonds.push({
      id: nextId++,
      a: mol.getBondAtom(0, b) + 1,
      b: mol.getBondAtom(1, b) + 1,
      order: order as BondOrder,
    });
  }

  return { atoms, bonds, nextId };
}

export function moleculeFromSmiles(ocl: OCL, smiles: string): Molecule {
  return fromOclMolecule(ocl.Molecule.fromSmiles(smiles));
}
