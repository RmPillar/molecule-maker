import {
  checkAddAtom,
  checkAddRing,
  checkAttach,
  checkBondOrder,
  connectableAtoms,
  checkReplaceAtom,
  replaceAtom,
  setBondOrder,
  type Availability,
} from "./edits";
import { aromaticRings } from "./aromatic";
import { ELEMENTS, ELEMENT_ORDER, type ElementSymbol } from "./elements";
import {
  freeSlots,
  getAtom,
  getBond,
  usedSlots,
  type AtomId,
  type BondId,
  type BondOrder,
  type Molecule,
} from "./molecule";
import { RING_ORDER, RING_TEMPLATES, type RingKind } from "./rings";

// Plain data for the menus, so availability rules are testable without Vue

export interface ElementOption {
  readonly symbol: ElementSymbol;
  readonly name: string;
  readonly color: number;
  readonly availability: Availability;
}

export interface RingOption {
  readonly kind: RingKind;
  readonly name: string;
  readonly size: number;
  readonly aromatic: boolean;
  readonly availability: Availability;
}

export interface AtomMenuModel {
  readonly atomId: AtomId;
  readonly element: ElementSymbol;
  readonly name: string;
  readonly color: number;
  readonly usedSlots: number;
  readonly valence: number;
  /** Whether anything at all can be added */
  readonly add: Availability;
  /** Whether another molecule can be bonded on here */
  readonly attach: Availability;
  /** Whether this atom can be bonded to another atom in the molecule */
  readonly connect: Availability;
  readonly elements: readonly ElementOption[];
  readonly rings: readonly RingOption[];
  /** Elements this atom could become */
  readonly replacements: readonly ReplacementOption[];
}

export interface ReplacementOption extends ElementOption {
  /** Hydrogens that would be removed because they no longer fit */
  readonly removesHydrogens: number;
}

export function atomMenu(molecule: Molecule, atomId: AtomId): AtomMenuModel {
  const { element } = getAtom(molecule, atomId);
  const info = ELEMENTS[element];
  const add = checkAddAtom(molecule, atomId);

  return {
    atomId,
    element,
    name: info.name,
    color: info.color,
    usedSlots: usedSlots(molecule, atomId),
    valence: info.valence,
    add,
    attach: checkAttach(molecule, atomId),
    connect: connectAvailability(molecule, atomId),
    elements: elementOptions(() => add),
    rings: RING_ORDER.map((kind) => ({
      kind,
      name: RING_TEMPLATES[kind].name,
      size: RING_TEMPLATES[kind].bondOrders.length,
      aromatic: kind === "benzene",
      availability: checkAddRing(molecule, atomId),
    })),
    replacements: elementOptions((symbol) =>
      checkReplaceAtom(molecule, atomId, symbol),
    ).map((option) => ({
      ...option,
      removesHydrogens: option.availability.ok
        ? replaceAtom(molecule, atomId, option.symbol).removed.length
        : 0,
    })),
  };
}

function connectAvailability(molecule: Molecule, atomId: AtomId): Availability {
  const own = checkAttach(molecule, atomId);
  if (!own.ok) {
    return own;
  }
  return connectableAtoms(molecule, atomId).length > 0
    ? { ok: true }
    : { ok: false, reason: "No other atom has room for a bond to this one" };
}

/** Every element, with availability decided by `check` */
export function elementOptions(
  check: (symbol: ElementSymbol) => Availability = () => ({ ok: true }),
): ElementOption[] {
  return ELEMENT_ORDER.map((symbol) => ({
    symbol,
    name: ELEMENTS[symbol].name,
    color: ELEMENTS[symbol].color,
    availability: check(symbol),
  }));
}

const ORDER_NAMES: Record<BondOrder, string> = {
  1: "Single",
  2: "Double",
  3: "Triple",
};

export interface BondOption {
  readonly order: BondOrder;
  readonly name: string;
  readonly current: boolean;
  readonly availability: Availability;
  /** Hydrogens that would be removed to make room */
  readonly removesHydrogens: number;
}

export interface BondMenuModel {
  readonly bondId: BondId;
  /** e.g. "C–O" */
  readonly label: string;
  readonly orderName: string;
  /** In a ring drawn with a circle for its delocalised electrons */
  readonly aromatic: boolean;
  readonly options: readonly BondOption[];
}

export function bondMenu(molecule: Molecule, bondId: BondId): BondMenuModel {
  const bond = getBond(molecule, bondId);
  const ends = [bond.a, bond.b].map((id) => getAtom(molecule, id).element);

  return {
    bondId,
    label: ends.join("–"),
    orderName: ORDER_NAMES[bond.order],
    aromatic: aromaticRings(molecule).some((ring) =>
      ring.bonds.includes(bondId),
    ),
    options: ([1, 2, 3] as const).map((order) => {
      const availability = checkBondOrder(molecule, bondId, order);
      return {
        order,
        name: ORDER_NAMES[order],
        current: order === bond.order,
        availability,
        removesHydrogens:
          availability.ok && order > bond.order
            ? setBondOrder(molecule, bondId, order).removed.length
            : 0,
      };
    }),
  };
}

/** Empty slots that Fill H would fill (hydrogens themselves are skipped) */
export function fillableSlots(molecule: Molecule): number {
  return molecule.atoms
    .filter((atom) => atom.element !== "H")
    .reduce((sum, atom) => sum + freeSlots(molecule, atom.id), 0);
}
