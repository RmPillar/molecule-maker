import type { ElementSymbol } from "../elements";
import { connectedComponents, subMolecule } from "../fragments";
import {
  attachedHydrogens,
  chargeOf,
  freeSlots,
  getAtom,
  neighbours,
  withCharge,
  type AtomId,
  type Molecule,
} from "../molecule";
import { Unsupported } from "./errors";
import { Structure } from "./structure";

/** Names a neutral, single-piece molecule (the namer itself) */
type NameNeutral = (molecule: Molecule) => string;

/**
 * Ions with one non-hydrogen atom (or none), by element and charge. Any
 * hydrogens are implied: N⁺ is NH₄⁺, O⁻ is OH⁻.
 */
const SIMPLE_IONS: Partial<Record<ElementSymbol, Record<number, string>>> = {
  Na: { 1: "sodium" },
  K: { 1: "potassium" },
  Mg: { 2: "magnesium" },
  Ca: { 2: "calcium" },
  H: { [-1]: "hydride", 1: "hydron" },
  F: { [-1]: "fluoride" },
  Cl: { [-1]: "chloride" },
  Br: { [-1]: "bromide" },
  I: { [-1]: "iodide" },
  O: { [-2]: "oxide", [-1]: "hydroxide" },
  S: { [-2]: "sulfide" },
  N: { 1: "ammonium" },
};

/**
 * Names for charged molecules and salts:
 *
 * - simple ions: chloride, sodium, ammonium, hydroxide;
 * - anions of acids, alcohols and thiols, with every such group
 *   deprotonated: acetate, propanoate, methanolate, ethane-1,2-diolate;
 * - protonated amines, every amine group: methanaminium, anilinium;
 * - salts: cations then anions, each named once ("sodium acetate",
 *   "calcium chloride").
 *
 * Throws `Unsupported` for anything else (zwitterions, nitro groups,
 * phosphates, …), which shows PubChem's name instead.
 */
export function ionicName(
  molecule: Molecule,
  nameNeutral: NameNeutral,
): string {
  const pieces = connectedComponents(molecule).map((ids) => {
    const piece = subMolecule(molecule, ids);
    const charge = ids.reduce(
      (sum, id) => sum + chargeOf(getAtom(molecule, id)),
      0,
    );
    return { piece, charge };
  });
  if (pieces.length === 1) {
    return ionName(pieces[0]!.piece, nameNeutral);
  }

  const net = pieces.reduce((sum, { charge }) => sum + charge, 0);
  if (net !== 0 || pieces.some(({ charge }) => charge === 0)) {
    throw new Unsupported("Not a salt");
  }
  const named = (positive: boolean) => [
    ...new Set(
      pieces
        .filter(({ charge }) => charge > 0 === positive)
        .map(({ piece }) => ionName(piece, nameNeutral))
        .sort(),
    ),
  ];
  return [...named(true), ...named(false)].join(" ");
}

/** One ion (a single piece) */
function ionName(piece: Molecule, nameNeutral: NameNeutral): string {
  const heavy = piece.atoms.filter((atom) => atom.element !== "H");
  const charged = piece.atoms.filter((atom) => chargeOf(atom) !== 0);
  if (charged.length === 0) {
    return nameNeutral(piece);
  }

  // H⁺, H⁻, or one atom with only hydrogens on it
  const centre =
    heavy.length === 1 ? heavy[0]! : heavy.length === 0 ? charged[0]! : null;
  if (centre && charged.length === 1 && charged[0] === centre) {
    const name = SIMPLE_IONS[centre.element]?.[chargeOf(centre)];
    if (name) {
      return name;
    }
    throw new Unsupported("Unnamed simple ion");
  }

  const sign = Math.sign(chargeOf(charged[0]!));
  if (charged.some((atom) => Math.sign(chargeOf(atom)) !== sign)) {
    throw new Unsupported("Zwitterion");
  }
  return sign < 0
    ? anionName(piece, nameNeutral)
    : cationName(piece, nameNeutral);
}

/** Acid, alcohol and thiol anions: the neutral name with "-ate" */
function anionName(piece: Molecule, nameNeutral: NameNeutral): string {
  const charged = piece.atoms.filter((atom) => chargeOf(atom) !== 0);
  if (
    !charged.every(
      (atom) =>
        chargeOf(atom) === -1 && (atom.element === "O" || atom.element === "S"),
    )
  ) {
    throw new Unsupported("Unnamed anion");
  }
  // Each takes back its hydrogen (as an empty slot)
  const neutral = neutralise(piece, new Set(charged.map((atom) => atom.id)));
  const structure = new Structure(neutral);
  const kind = structure.principalGroup;
  const groups = kind ? structure.groupAtoms(kind) : new Set<AtomId>();
  // Every principal group has to be the one deprotonated, once each
  const owners = charged.map((atom) =>
    kind === "acid"
      ? neighbours(neutral, atom.id).find((id) => groups.has(id))
      : groups.has(atom.id)
        ? atom.id
        : undefined,
  );
  if (
    owners.some((owner) => owner === undefined) ||
    new Set(owners).size !== groups.size ||
    owners.length !== groups.size
  ) {
    throw new Unsupported("Anion of a group that isn't principal");
  }

  const name = nameNeutral(neutral);
  if (kind === "acid" && name.endsWith("ic acid")) {
    return name.slice(0, -"ic acid".length) + "ate";
  }
  if ((kind === "alcohol" || kind === "thiol") && name.endsWith("ol")) {
    return name + "ate";
  }
  throw new Unsupported("Unnamed anion");
}

/** Protonated amines: the neutral name with "-aminium" */
function cationName(piece: Molecule, nameNeutral: NameNeutral): string {
  const charged = piece.atoms.filter((atom) => chargeOf(atom) !== 0);
  if (!charged.every((atom) => chargeOf(atom) === 1 && atom.element === "N")) {
    throw new Unsupported("Unnamed cation");
  }
  const neutral = neutralise(piece, new Set(charged.map((atom) => atom.id)));
  const structure = new Structure(neutral);
  const amines = structure.groupAtoms("amine");
  if (
    structure.principalGroup !== "amine" ||
    charged.some((atom) => !amines.has(atom.id)) ||
    charged.length !== amines.size
  ) {
    throw new Unsupported("Cation of a group that isn't principal");
  }

  const name = nameNeutral(neutral);
  // methanamine → methanaminium, aniline → anilinium
  if (name.endsWith("amine") || name.endsWith("aniline")) {
    return name.slice(0, -1) + "ium";
  }
  throw new Unsupported("Unnamed cation");
}

/**
 * The piece with the given atoms' charges removed and their hydrogen given
 * back (O⁻ → OH) or taken away (NH₃⁺ → NH₂). Throws if an N⁺ has no
 * hydrogen to lose (a quaternary ammonium).
 */
function neutralise(piece: Molecule, ids: ReadonlySet<AtomId>): Molecule {
  const drop = new Set<AtomId>();
  for (const id of ids) {
    const atom = getAtom(piece, id);
    if (chargeOf(atom) > 0 && freeSlots(piece, id) === 0) {
      const hydrogen = attachedHydrogens(piece, id).sort((a, b) => b - a)[0];
      if (hydrogen === undefined) {
        throw new Unsupported("No hydrogen to remove");
      }
      drop.add(hydrogen);
    }
  }
  return {
    atoms: piece.atoms
      .filter((atom) => !drop.has(atom.id))
      .map((atom) => (ids.has(atom.id) ? withCharge(atom, 0) : atom)),
    bonds: piece.bonds.filter((bond) => !drop.has(bond.a) && !drop.has(bond.b)),
    nextId: piece.nextId,
  };
}
