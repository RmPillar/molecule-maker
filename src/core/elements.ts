export type ElementSymbol =
  | "C"
  | "H"
  | "O"
  | "N"
  | "S"
  | "P"
  | "F"
  | "Cl"
  | "Br"
  | "I"
  | "Na"
  | "K"
  | "Mg"
  | "Ca";

export interface ElementInfo {
  readonly symbol: ElementSymbol;
  readonly name: string;
  /**
   * Number of bond slots when uncharged; a bond of order n uses n of them.
   * Metals are only ever ions, so theirs is 0 (see `valenceFor`)
   */
  readonly valence: number;
  /** Molymod-style display colour */
  readonly color: number;
  /**
   * Covalent radius in ångströms, used to size the spheres (metals, which
   * never bond, use their ion's radius)
   */
  readonly covalentRadius: number;
  /** Standard atomic weight in g/mol */
  readonly mass: number;
}

export const ELEMENTS: Readonly<Record<ElementSymbol, ElementInfo>> = {
  C: {
    symbol: "C",
    name: "Carbon",
    valence: 4,
    color: 0x2a2a2e,
    covalentRadius: 0.76,
    mass: 12.011,
  },
  H: {
    symbol: "H",
    name: "Hydrogen",
    valence: 1,
    color: 0xf4f4f5,
    covalentRadius: 0.31,
    mass: 1.008,
  },
  O: {
    symbol: "O",
    name: "Oxygen",
    valence: 2,
    color: 0xdc2626,
    covalentRadius: 0.66,
    mass: 15.999,
  },
  N: {
    symbol: "N",
    name: "Nitrogen",
    valence: 3,
    color: 0x2563eb,
    covalentRadius: 0.71,
    mass: 14.007,
  },
  S: {
    symbol: "S",
    name: "Sulfur",
    valence: 2,
    color: 0xfacc15,
    covalentRadius: 1.05,
    mass: 32.06,
  },
  P: {
    symbol: "P",
    name: "Phosphorus",
    valence: 3,
    color: 0xf97316,
    covalentRadius: 1.07,
    mass: 30.974,
  },
  F: {
    symbol: "F",
    name: "Fluorine",
    valence: 1,
    color: 0x86efac,
    covalentRadius: 0.57,
    mass: 18.998,
  },
  Cl: {
    symbol: "Cl",
    name: "Chlorine",
    valence: 1,
    color: 0x16a34a,
    covalentRadius: 1.02,
    mass: 35.45,
  },
  Br: {
    symbol: "Br",
    name: "Bromine",
    valence: 1,
    color: 0x7f1d1d,
    covalentRadius: 1.2,
    mass: 79.904,
  },
  I: {
    symbol: "I",
    name: "Iodine",
    valence: 1,
    color: 0x7e22ce,
    covalentRadius: 1.39,
    mass: 126.9,
  },
  Na: {
    symbol: "Na",
    name: "Sodium",
    valence: 0,
    color: 0x8b5cf6,
    covalentRadius: 1.02,
    mass: 22.99,
  },
  K: {
    symbol: "K",
    name: "Potassium",
    valence: 0,
    color: 0xc026d3,
    covalentRadius: 1.38,
    mass: 39.098,
  },
  Mg: {
    symbol: "Mg",
    name: "Magnesium",
    valence: 0,
    color: 0x0d9488,
    covalentRadius: 0.72,
    mass: 24.305,
  },
  Ca: {
    symbol: "Ca",
    name: "Calcium",
    valence: 0,
    color: 0x94a3b8,
    covalentRadius: 1.0,
    mass: 40.078,
  },
};

/** Every element, in display order */
export const ALL_ELEMENTS: readonly ElementSymbol[] = [
  "C",
  "H",
  "O",
  "N",
  "S",
  "P",
  "F",
  "Cl",
  "Br",
  "I",
  "Na",
  "K",
  "Mg",
  "Ca",
];

/** Metals, which only appear as ions with a fixed charge and no bonds */
export const METAL_IONS: readonly ElementSymbol[] = ["Na", "K", "Mg", "Ca"];

/** Display order for the add-atom menu (elements that can bond) */
export const ELEMENT_ORDER: readonly ElementSymbol[] = [
  "C",
  "H",
  "O",
  "N",
  "S",
  "P",
  "F",
  "Cl",
  "Br",
  "I",
];

/**
 * Charges each element can carry and the bonds it makes with each. Valence
 * follows the charge isoelectronically: N⁺ bonds like C, O⁻ like F, C⁻ like
 * N. Metals have one fixed charge and never bond.
 */
const BONDS_BY_CHARGE: Readonly<
  Record<ElementSymbol, Readonly<Partial<Record<number, number>>>>
> = {
  C: { [-1]: 3, 0: 4, 1: 3 },
  N: { [-1]: 2, 0: 3, 1: 4 },
  P: { [-1]: 2, 0: 3, 1: 4 },
  O: { [-2]: 0, [-1]: 1, 0: 2, 1: 3 },
  // S²⁺ (bonding like Si) makes sulfate: S²⁺ with four O⁻
  S: { [-2]: 0, [-1]: 1, 0: 2, 1: 3, 2: 4 },
  F: { [-1]: 0, 0: 1 },
  Cl: { [-1]: 0, 0: 1 },
  Br: { [-1]: 0, 0: 1 },
  I: { [-1]: 0, 0: 1 },
  H: { [-1]: 0, 0: 1, 1: 0 },
  Na: { 1: 0 },
  K: { 1: 0 },
  Mg: { 2: 0 },
  Ca: { 2: 0 },
};

/** Charges an element allows, lowest first */
export function allowedCharges(element: ElementSymbol): number[] {
  return Object.keys(BONDS_BY_CHARGE[element])
    .map(Number)
    .sort((a, b) => a - b);
}

export function isAllowedCharge(element: ElementSymbol, charge: number) {
  return BONDS_BY_CHARGE[element][charge] !== undefined;
}

/** The charge an element starts with: 0, or a metal's fixed charge */
export function defaultCharge(element: ElementSymbol): number {
  return isAllowedCharge(element, 0) ? 0 : allowedCharges(element)[0]!;
}

/** Bond slots for an element at a charge (0 if the charge isn't allowed) */
export function valenceFor(element: ElementSymbol, charge = 0): number {
  return BONDS_BY_CHARGE[element][charge] ?? 0;
}

/** "+", "−", "2+", "2−"; empty for 0 */
export function chargeLabel(charge: number): string {
  if (charge === 0) {
    return "";
  }
  const sign = charge > 0 ? "+" : "−";
  return Math.abs(charge) === 1 ? sign : `${Math.abs(charge)}${sign}`;
}
