import {
  checkAddAtom,
  checkAddRing,
  checkAttach,
  checkBondOrder,
  checkCharge,
  checkRemoveBond,
  connectableAtoms,
  checkReplaceAtom,
  replaceAtom,
  setBondOrder,
  type Availability,
} from "./edits";
import { aromaticRings } from "./aromatic";
import {
  allowedCharges,
  ELEMENTS,
  ELEMENT_ORDER,
  type ElementSymbol,
} from "./elements";
import {
  chargeOf,
  freeSlots,
  getAtom,
  getBond,
  usedSlots,
  type AtomId,
  type BondId,
  type BondOrder,
  type Molecule,
  valenceOf,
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
  /** Bond slots at its current charge */
  readonly valence: number;
  readonly charge: number;
  /** Charges it could be given; empty when it can only have one */
  readonly charges: readonly ChargeOption[];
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

export interface ChargeOption {
  readonly charge: number;
  /** "−2", "−1", "0", "+1", "+2" */
  readonly label: string;
  readonly current: boolean;
  readonly availability: Availability;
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
    valence: valenceOf(molecule, atomId),
    charge: chargeOf(getAtom(molecule, atomId)),
    charges: chargeOptions(molecule, atomId),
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

function chargeOptions(molecule: Molecule, atomId: AtomId): ChargeOption[] {
  const atom = getAtom(molecule, atomId);
  const charges = allowedCharges(atom.element);
  if (charges.length < 2) {
    return [];
  }
  return charges.map((charge) => {
    return {
      charge,
      // Signed numbers, so the row reads like a scale
      label: charge > 0 ? `+${charge}` : charge < 0 ? `−${-charge}` : "0",
      current: charge === chargeOf(atom),
      availability: checkCharge(molecule, atomId, charge),
    };
  });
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
  /** Whether the bond can be removed (only ring bonds can) */
  readonly remove: Availability;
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
    remove: checkRemoveBond(molecule, bondId),
  };
}

/** Empty slots that Fill H would fill (hydrogens themselves are skipped) */
export function fillableSlots(molecule: Molecule): number {
  return molecule.atoms
    .filter((atom) => atom.element !== "H")
    .reduce((sum, atom) => sum + freeSlots(molecule, atom.id), 0);
}
