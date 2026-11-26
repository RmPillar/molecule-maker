import type * as OCLModule from "openchemlib";
import { isAllowedCharge, type ElementSymbol } from "../core/elements";
import { connectedComponents, subMolecule } from "../core/fragments";
import { centred, type Layout } from "../core/layout/layout";
import { arrangePieces } from "../core/layout/pieces";
import { vec3, type Vec3 } from "../core/layout/vec";
import {
  chargeOf,
  getAtom,
  neighbours,
  type Atom,
  type AtomId,
  type Bond,
  type BondId,
  type BondOrder,
  type BondStereo,
  type Molecule,
  type Parity,
} from "../core/molecule";
import { writeSmiles, type SmilesOptions } from "../core/smiles";
import {
  bondEnds,
  bondStereoFromPositions,
  bondStereoForHeavy,
  IMPLICIT_H,
  parityForHeavy,
  parityFromPositions,
  stereoNeighbours,
} from "../core/stereo";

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
  Na: 11,
  Mg: 12,
  K: 19,
  Ca: 20,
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
 * Converts to an OpenChemLib molecule by way of our own SMILES, which
 * carries stereochemistry and gives each non-hydrogen atom a map number of
 * its index + 1. Hydrogens become implicit (OCL drops explicit ones when
 * parsing anyway); see `realisticLayout` for matching them back.
 * Molecules of only hydrogen are built directly.
 */
export function toOclMolecule(
  ocl: OCL,
  molecule: Molecule,
  options?: SmilesOptions,
): OCLModule.Molecule {
  if (molecule.atoms.some((atom) => atom.element !== "H")) {
    return ocl.Molecule.fromSmiles(writeSmiles(molecule, options));
  }
  const mol = new ocl.Molecule(molecule.atoms.length, molecule.bonds.length);
  const indexOf = new Map<number, number>();
  molecule.atoms.forEach((atom, i) => {
    const index = mol.addAtom(ATOMIC_NUMBERS[atom.element]);
    mol.setAtomMapNo(index, i + 1, false);
    mol.setAtomCharge(index, chargeOf(atom));
    indexOf.set(atom.id, index);
  });
  for (const bond of molecule.bonds) {
    const index = mol.addBond(indexOf.get(bond.a)!, indexOf.get(bond.b)!);
    mol.setBondOrder(index, bond.order);
  }
  return mol;
}

/** OCL atom index for each of our atoms that has a map number */
function mappedAtoms(
  mol: OCLModule.Molecule,
  molecule: Molecule,
): Map<AtomId, number> {
  const result = new Map<AtomId, number>();
  for (let i = 0; i < mol.getAllAtoms(); i++) {
    const atom = molecule.atoms[mol.getAtomMapNo(i) - 1];
    if (mol.getAtomMapNo(i) > 0 && atom) {
      result.set(atom.id, i);
    }
  }
  return result;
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
  return drawDiagram(ocl, toOclMolecule(ocl, molecule));
}

/**
 * The same drawing straight from SMILES (library cards): no need to build
 * our molecule, which for stereo SMILES means a 3D conformer
 */
export function structureDiagramFromSmiles(
  ocl: OCL,
  smiles: string,
): StructureDiagram | null {
  return smiles ? drawDiagram(ocl, ocl.Molecule.fromSmiles(smiles)) : null;
}

function drawDiagram(ocl: OCL, mol: OCLModule.Molecule): StructureDiagram {
  mol.removeExplicitHydrogens();
  // Wedge and hash bonds come from the stereo parities
  mol.inventCoordinates();
  // A double bond with unknown E/Z is drawn crossed, which reads as an
  // error here; unspecified is the default, so draw it plainly
  for (let b = 0; b < mol.getAllBonds(); b++) {
    if (mol.getBondType(b) === ocl.Molecule.cBondTypeCross) {
      mol.setBondType(b, ocl.Molecule.cBondTypeDouble);
    }
  }

  // Each drawing scopes its styles by id, so ids must differ on one page
  const id = `structure-${++diagramCount}`;
  const raw = mol.toSVG(400, 400, id, {
    autoCrop: true,
    autoCropMargin: 8,
    // Wedges show the stereo; R/S, E/Z, "abs" and "?" labels would clutter
    suppressChiralText: true,
    suppressCIPParity: true,
    suppressESR: true,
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

/** Bond length in a flat layout, in ångströms (OpenChemLib's are 1 long) */
const FLAT_BOND_LENGTH = 1.5;

/**
 * Flat positions in the XY plane, laid out by OpenChemLib as for the
 * structure diagram. A skeletal formula doesn't draw hydrogens on other
 * atoms, so each sits on its atom. Null if an atom couldn't be placed.
 */
export function flatLayout(ocl: OCL, molecule: Molecule): Layout | null {
  if (molecule.atoms.length === 0) {
    return new Map();
  }
  const mol = toOclMolecule(ocl, molecule);
  mol.inventCoordinates();

  // OpenChemLib's y runs down the page
  const layout: Layout = new Map();
  for (const [id, i] of mappedAtoms(mol, molecule)) {
    layout.set(
      id,
      vec3(
        mol.getAtomX(i) * FLAT_BOND_LENGTH,
        -mol.getAtomY(i) * FLAT_BOND_LENGTH,
        0,
      ),
    );
  }
  for (const atom of molecule.atoms) {
    if (layout.has(atom.id)) {
      continue;
    }
    const host = neighbours(molecule, atom.id)
      .map((id) => layout.get(id))
      .find((position) => position !== undefined);
    if (!host) {
      return null;
    }
    layout.set(atom.id, host);
  }
  return centred(layout);
}

/**
 * Canonical SMILES, with empty slots read as hydrogens. It's also the
 * PubChem query, so phosphorus and sulfur written with separated charges
 * (P⁺–O⁻, as the editor builds phosphate) are given their usual double
 * bonds (P=O), which is how PubChem records them.
 */
export function canonicalSmiles(ocl: OCL, molecule: Molecule): string {
  if (molecule.atoms.length === 0) {
    return "";
  }
  const mol = toOclMolecule(ocl, molecule);
  expandValence(ocl, mol);
  return mol.toIsomericSmiles();
}

/** Turns P⁺–O⁻ and S⁺–O⁻ (S²⁺ twice) into P=O and S=O */
export function expandValence(ocl: OCL, mol: OCLModule.Molecule) {
  mol.ensureHelperArrays(ocl.Molecule.cHelperNeighbours);
  for (let i = 0; i < mol.getAllAtoms(); i++) {
    if (mol.getAtomicNo(i) !== 15 && mol.getAtomicNo(i) !== 16) {
      continue;
    }
    for (let k = 0; k < mol.getConnAtoms(i); k++) {
      const oxygen = mol.getConnAtom(i, k);
      const bond = mol.getConnBond(i, k);
      if (
        mol.getAtomCharge(i) > 0 &&
        mol.getAtomicNo(oxygen) === 8 &&
        mol.getAtomCharge(oxygen) === -1 &&
        mol.getBondOrder(bond) === 1
      ) {
        mol.setAtomCharge(i, mol.getAtomCharge(i) - 1);
        mol.setAtomCharge(oxygen, 0);
        mol.setBondOrder(bond, 2);
      }
    }
  }
}

/**
 * Realistic 3D positions: OpenChemLib builds a likely conformer (filling
 * empty slots with temporary hydrogens), then MMFF94s minimises its energy.
 * Separate pieces (ions) each get their own, then are placed next to their
 * counter-ions. Only the molecule's own atoms are returned. Null if no
 * conformer is found.
 */
export function realisticLayout(ocl: OCL, molecule: Molecule): Layout | null {
  if (molecule.atoms.length === 0) {
    return new Map();
  }
  const pieces = connectedComponents(molecule);
  if (pieces.length === 1) {
    return pieceLayout(ocl, molecule);
  }
  const layout: Layout = new Map();
  for (const piece of pieces) {
    const part = pieceLayout(ocl, subMolecule(molecule, piece));
    if (!part) {
      return null;
    }
    for (const [id, p] of part) {
      layout.set(id, p);
    }
  }
  return arrangePieces(molecule, layout);
}

/** A conformer for one connected piece */
function pieceLayout(ocl: OCL, molecule: Molecule): Layout | null {
  if (molecule.atoms.length === 1) {
    // A lone atom or ion has no shape to find
    return new Map([[molecule.atoms[0]!.id, vec3(0, 0, 0)]]);
  }

  const generator = new ocl.ConformerGenerator(CONFORMER_SEED);
  const conformer = generator.getOneConformerAsMolecule(
    toOclMolecule(ocl, molecule),
  );
  if (!conformer) {
    return null;
  }

  try {
    const forceField = new ocl.ForceFieldMMFF94(conformer, "MMFF94s");
    forceField.minimise();
  } catch {
    // MMFF94 has no parameters for some charged atoms (carbonate's oxygens,
    // S²⁺); the generator's own geometry is close enough
  }
  conformer.ensureHelperArrays(ocl.Molecule.cHelperNeighbours);

  const at = (i: number) =>
    vec3(conformer.getAtomX(i), conformer.getAtomY(i), conformer.getAtomZ(i));
  const layout: Layout = new Map();
  const mapped = mappedAtoms(conformer, molecule);
  for (const [id, i] of mapped) {
    layout.set(id, at(i));
  }

  // Our explicit hydrogens take the places of the conformer's hydrogens on
  // the same atom (they're interchangeable; a stereocentre has only one)
  const ours = new Map<number, AtomId>(
    [...mapped].map(([id, i]) => [i, id] as const),
  );
  const taken = new Set<AtomId>();
  for (let i = 0; i < conformer.getAllAtoms(); i++) {
    if (conformer.getAtomicNo(i) !== 1 || conformer.getAtomMapNo(i) > 0) {
      continue;
    }
    const host = ours.get(conformer.getConnAtom(i, 0));
    const hydrogen =
      host === undefined
        ? undefined
        : neighbours(molecule, host).find(
            (id) => getAtom(molecule, id).element === "H" && !taken.has(id),
          );
    if (hydrogen !== undefined) {
      taken.add(hydrogen);
      layout.set(hydrogen, at(i));
    }
  }

  return layout.size === molecule.atoms.length ? layout : null;
}

/** R/S and E/Z for one molecule, and which way each choice would go */
export interface StereoAnalysis {
  readonly centres: readonly {
    readonly atomId: AtomId;
    /** Its label as set, or null while unspecified */
    readonly label: "R" | "S" | null;
    /**
     * The label it would have with parity "cw" expressed with hydrogens as
     * 0 (see stereo.ts), so it holds whether its hydrogen is explicit
     */
    readonly ifCw: "R" | "S" | null;
  }[];
  readonly bonds: readonly {
    readonly bondId: BondId;
    readonly label: "E" | "Z" | null;
    /** The label it would have as "cis", with hydrogens as 0 */
    readonly ifCis: "E" | "Z" | null;
  }[];
}

const centreLabel = (parity: number): "R" | "S" | null =>
  parity === 1 ? "R" : parity === 2 ? "S" : null;
const bondLabel = (parity: number): "E" | "Z" | null =>
  parity === 1 ? "E" : parity === 2 ? "Z" : null;

/**
 * Which atoms are stereocentres and which double bonds can be cis/trans
 * (whether or not they're specified), with their CIP labels.
 */
export function stereoAnalysis(ocl: OCL, molecule: Molecule): StereoAnalysis {
  if (!molecule.atoms.some((atom) => atom.element !== "H")) {
    return { centres: [], bonds: [] };
  }
  const analyse = (options?: SmilesOptions) => {
    const mol = toOclMolecule(ocl, molecule, options);
    mol.ensureHelperArrays(ocl.Molecule.cHelperCIP);
    return { mol, mapped: mappedAtoms(mol, molecule) };
  };
  const { mol, mapped } = analyse();
  const indexOf = (id: AtomId) => mapped.get(id);

  const centres = molecule.atoms.flatMap((atom) => {
    const i = indexOf(atom.id);
    if (i === undefined || !mol.isAtomStereoCenter(i)) {
      return [];
    }
    const trial = analyse({
      parities: new Map([[atom.id, parityForHeavy(molecule, atom.id, "cw")]]),
    });
    return [
      {
        atomId: atom.id,
        label: atom.parity ? centreLabel(mol.getAtomCIPParity(i)) : null,
        ifCw: centreLabel(
          trial.mol.getAtomCIPParity(trial.mapped.get(atom.id)!),
        ),
      },
    ];
  });

  const bondIndex = (
    target: OCLModule.Molecule,
    map: Map<AtomId, number>,
    bond: Bond,
  ) => {
    const a = map.get(bond.a);
    const b = map.get(bond.b);
    if (a === undefined || b === undefined) {
      return undefined;
    }
    for (let k = 0; k < target.getAllBonds(); k++) {
      const ends = [target.getBondAtom(0, k), target.getBondAtom(1, k)];
      if (ends.includes(a) && ends.includes(b)) {
        return k;
      }
    }
    return undefined;
  };
  const bonds = molecule.bonds.flatMap((bond) => {
    const k = bond.order === 2 ? bondIndex(mol, mapped, bond) : undefined;
    if (
      k === undefined ||
      mol.getBondParity(k) === ocl.Molecule.cBondParityNone
    ) {
      return [];
    }
    const trial = analyse({
      bondStereo: new Map([
        [bond.id, bondStereoForHeavy(molecule, bond, "cis")],
      ]),
    });
    const trialIndex = bondIndex(trial.mol, trial.mapped, bond);
    return [
      {
        bondId: bond.id,
        label: bond.stereo ? bondLabel(mol.getBondCIPParity(k)) : null,
        ifCis:
          trialIndex === undefined
            ? null
            : bondLabel(trial.mol.getBondCIPParity(trialIndex)),
      },
    ];
  });

  return { centres, bonds };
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
    const charge = mol.getAtomCharge(i);
    if (!element || !isAllowedCharge(element, charge)) {
      throw new Error(`Unsupported atom ${mol.getAtomLabel(i)}${charge || ""}`);
    }
    atoms.push({ id: i + 1, element, ...(charge !== 0 ? { charge } : {}) });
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
  const mol = ocl.Molecule.fromSmiles(smiles);
  return withStereoFrom(ocl, mol, fromOclMolecule(mol));
}

/**
 * Copies OCL's specified stereo onto our molecule (whose ids are OCL's
 * indexes + 1). Our parities are defined by shape, so they're read off a
 * 3D conformer of the same molecule.
 */
function withStereoFrom(
  ocl: OCL,
  mol: OCLModule.Molecule,
  molecule: Molecule,
): Molecule {
  mol.ensureHelperArrays(ocl.Molecule.cHelperParities);
  const specified = (p: number) => p === 1 || p === 2;
  const centres = molecule.atoms.filter(
    (_, i) => mol.isAtomStereoCenter(i) && specified(mol.getAtomParity(i)),
  );
  // Double bonds in small rings have a fixed configuration, not a choice
  const doubles = molecule.bonds.filter(
    (_, k) =>
      mol.getBondOrder(k) === 2 &&
      specified(mol.getBondParity(k)) &&
      (!mol.isRingBond(k) || mol.getBondRingSize(k) >= 8),
  );
  if (centres.length === 0 && doubles.length === 0) {
    return molecule;
  }

  for (let i = 0; i < mol.getAllAtoms(); i++) {
    mol.setAtomMapNo(i, i + 1, false);
  }
  const conformer = new ocl.ConformerGenerator(
    CONFORMER_SEED,
  ).getOneConformerAsMolecule(mol);
  if (!conformer) {
    return molecule;
  }
  conformer.ensureHelperArrays(ocl.Molecule.cHelperNeighbours);
  const position = new Map<AtomId, Vec3>();
  const hydrogenOn = new Map<AtomId, Vec3>();
  for (let i = 0; i < conformer.getAllAtoms(); i++) {
    const at = vec3(
      conformer.getAtomX(i),
      conformer.getAtomY(i),
      conformer.getAtomZ(i),
    );
    const mapNo = conformer.getAtomMapNo(i);
    if (mapNo > 0) {
      position.set(mapNo, at);
    } else if (conformer.getAtomicNo(i) === 1) {
      const host = conformer.getAtomMapNo(conformer.getConnAtom(i, 0));
      if (host > 0) {
        hydrogenOn.set(host, at);
      }
    }
  }
  // Implicit hydrogens (id 0 in a reference order) are the conformer's
  const place = (host: AtomId) => (id: AtomId) =>
    id === IMPLICIT_H ? hydrogenOn.get(host) : position.get(id);

  const parities = new Map<AtomId, Parity>();
  for (const atom of centres) {
    const order = stereoNeighbours(molecule, atom.id);
    const centre = position.get(atom.id);
    if (order && centre) {
      parities.set(
        atom.id,
        parityFromPositions(centre, order.map(place(atom.id))),
      );
    }
  }
  const stereo = new Map<BondId, BondStereo>();
  for (const bond of doubles) {
    const ends = bondEnds(molecule, bond);
    const a = position.get(bond.a);
    const b = position.get(bond.b);
    const refA = ends && place(bond.a)(ends.a[0]!);
    const refB = ends && place(bond.b)(ends.b[0]!);
    if (a && b && refA && refB) {
      stereo.set(bond.id, bondStereoFromPositions(a, b, refA, refB));
    }
  }

  return {
    ...molecule,
    atoms: molecule.atoms.map((atom) =>
      parities.has(atom.id)
        ? { ...atom, parity: parities.get(atom.id)! }
        : atom,
    ),
    bonds: molecule.bonds.map((bond) =>
      stereo.has(bond.id) ? { ...bond, stereo: stereo.get(bond.id)! } : bond,
    ),
  };
}
