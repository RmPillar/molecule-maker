import type { BondOrder } from "./molecule";

export type RingKind =
  "cyclopropane" | "cyclobutane" | "cyclopentane" | "cyclohexane" | "benzene";

export interface RingTemplate {
  readonly kind: RingKind;
  readonly name: string;
  /** Order of the bond from ring atom i to ring atom (i + 1) % size */
  readonly bondOrders: readonly BondOrder[];
}

// Benzene is stored in one Kekulé form; RDKit perceives aromaticity later
export const RING_TEMPLATES: Readonly<Record<RingKind, RingTemplate>> = {
  cyclopropane: {
    kind: "cyclopropane",
    name: "Cyclopropane",
    bondOrders: [1, 1, 1],
  },
  cyclobutane: {
    kind: "cyclobutane",
    name: "Cyclobutane",
    bondOrders: [1, 1, 1, 1],
  },
  cyclopentane: {
    kind: "cyclopentane",
    name: "Cyclopentane",
    bondOrders: [1, 1, 1, 1, 1],
  },
  cyclohexane: {
    kind: "cyclohexane",
    name: "Cyclohexane",
    bondOrders: [1, 1, 1, 1, 1, 1],
  },
  benzene: {
    kind: "benzene",
    name: "Benzene",
    bondOrders: [2, 1, 2, 1, 2, 1],
  },
};

/** Display order for the add-atom menu */
export const RING_ORDER: readonly RingKind[] = [
  "cyclopropane",
  "cyclobutane",
  "cyclopentane",
  "cyclohexane",
  "benzene",
];
