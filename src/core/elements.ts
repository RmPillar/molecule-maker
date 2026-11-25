export type ElementSymbol =
  "C" | "H" | "O" | "N" | "S" | "P" | "F" | "Cl" | "Br" | "I";

export interface ElementInfo {
  readonly symbol: ElementSymbol;
  readonly name: string;
  /** Number of bond slots; a bond of order n uses n of them */
  readonly valence: number;
  /** Molymod-style display colour */
  readonly color: number;
  /** Covalent radius in ångströms, used to size the spheres */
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
};

/** Display order for the add-atom menu */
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
