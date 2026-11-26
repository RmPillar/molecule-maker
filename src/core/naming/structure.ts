import { ELEMENTS, type ElementSymbol } from "../elements";
import type { AtomId, Molecule } from "../molecule";
import { Unsupported } from "./errors";

/** Suffix-capable groups, most senior first (IUPAC 2013, P-41) */
export const SUFFIX_SENIORITY = [
  "acid",
  "nitrile",
  "aldehyde",
  "ketone",
  "alcohol",
  "thiol",
  "amine",
] as const;
export type SuffixKind = (typeof SUFFIX_SENIORITY)[number];

export interface Edge {
  readonly to: AtomId;
  readonly order: number;
}

export interface Ring {
  /** Atoms in cyclic order */
  readonly atoms: readonly AtomId[];
  readonly benzene: boolean;
  /** No double or triple bonds inside the ring */
  readonly saturated: boolean;
}

const HALOGENS = new Set<ElementSymbol>(["F", "Cl", "Br", "I"]);

/**
 * The molecule as the namer sees it: heavy atoms only (hydrogens become
 * counts), rings, and functional groups. Throws `Unsupported` for anything
 * outside the namer's scope (heteroatom rings, fused rings, esters, amides,
 * imines, phosphorus, …).
 */
export class Structure {
  readonly atoms: AtomId[] = [];
  private elements = new Map<AtomId, ElementSymbol>();
  private edges = new Map<AtomId, Edge[]>();
  private hydrogens = new Map<AtomId, number>();

  readonly rings: Ring[] = [];
  private ringOf = new Map<AtomId, Ring>();

  // Functional group atoms, by the atom that defines them
  readonly acidCarbons = new Set<AtomId>();
  readonly aldehydeCarbons = new Set<AtomId>();
  readonly ketoneCarbons = new Set<AtomId>();
  readonly nitrileCarbons = new Set<AtomId>();
  readonly hydroxyOxygens = new Set<AtomId>(); // alcohols, not acid OH
  readonly thiolSulfurs = new Set<AtomId>();
  readonly amineNitrogens = new Set<AtomId>();

  /** The most senior suffix group present, if any */
  readonly principalGroup: SuffixKind | null;

  constructor(molecule: Molecule) {
    for (const atom of molecule.atoms) {
      // Ions are named from their neutral form (see ions.ts)
      if (atom.charge) {
        throw new Unsupported("Charged atom");
      }
      if (atom.element !== "H") {
        this.atoms.push(atom.id);
        this.elements.set(atom.id, atom.element);
        this.edges.set(atom.id, []);
      }
    }
    if (!this.atoms.some((id) => this.element(id) === "C")) {
      throw new Unsupported("No carbon");
    }

    for (const bond of molecule.bonds) {
      if (this.edges.has(bond.a) && this.edges.has(bond.b)) {
        this.edges.get(bond.a)!.push({ to: bond.b, order: bond.order });
        this.edges.get(bond.b)!.push({ to: bond.a, order: bond.order });
      }
    }
    for (const id of this.atoms) {
      const used = this.neighbours(id).reduce((sum, e) => sum + e.order, 0);
      this.hydrogens.set(id, ELEMENTS[this.element(id)].valence - used);
    }

    this.checkConnected();
    this.findRings();
    this.classify();

    this.principalGroup =
      SUFFIX_SENIORITY.find((kind) => this.groupAtoms(kind).size > 0) ?? null;
  }

  element(id: AtomId): ElementSymbol {
    return this.elements.get(id)!;
  }

  neighbours(id: AtomId): readonly Edge[] {
    return this.edges.get(id)!;
  }

  hydrogenCount(id: AtomId): number {
    return this.hydrogens.get(id)!;
  }

  order(a: AtomId, b: AtomId): number {
    return this.neighbours(a).find((e) => e.to === b)?.order ?? 0;
  }

  isCarbon(id: AtomId): boolean {
    return this.element(id) === "C";
  }

  ring(id: AtomId): Ring | undefined {
    return this.ringOf.get(id);
  }

  /** The atoms that identify each group kind */
  groupAtoms(kind: SuffixKind): ReadonlySet<AtomId> {
    switch (kind) {
      case "acid":
        return this.acidCarbons;
      case "nitrile":
        return this.nitrileCarbons;
      case "aldehyde":
        return this.aldehydeCarbons;
      case "ketone":
        return this.ketoneCarbons;
      case "alcohol":
        return this.hydroxyOxygens;
      case "thiol":
        return this.thiolSulfurs;
      case "amine":
        return this.amineNitrogens;
    }
  }

  /** Terminal =O on a carbon */
  doubleBondedOxygen(carbon: AtomId): AtomId | undefined {
    return this.neighbours(carbon).find(
      (e) => e.order === 2 && this.element(e.to) === "O",
    )?.to;
  }

  /** –OH on a carbon */
  hydroxyOn(carbon: AtomId): AtomId | undefined {
    return this.neighbours(carbon).find(
      (e) =>
        e.order === 1 &&
        this.element(e.to) === "O" &&
        this.neighbours(e.to).length === 1,
    )?.to;
  }

  /** ≡N on a nitrile carbon */
  nitrileNitrogen(carbon: AtomId): AtomId | undefined {
    return this.neighbours(carbon).find(
      (e) => e.order === 3 && this.element(e.to) === "N",
    )?.to;
  }

  // -------------------------------------------------------------------------

  private checkConnected() {
    const seen = new Set([this.atoms[0]!]);
    const queue = [this.atoms[0]!];
    while (queue.length > 0) {
      for (const { to } of this.neighbours(queue.pop()!)) {
        if (!seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
      }
    }
    if (seen.size !== this.atoms.length) {
      throw new Unsupported("More than one molecule");
    }
  }

  /** Each bond outside a BFS spanning tree closes exactly one ring */
  private findRings() {
    const parent = new Map<AtomId, AtomId | null>([[this.atoms[0]!, null]]);
    const order = [this.atoms[0]!];
    const closures: [AtomId, AtomId][] = [];

    for (let i = 0; i < order.length; i++) {
      const current = order[i]!;
      for (const { to } of this.neighbours(current)) {
        if (!parent.has(to)) {
          parent.set(to, current);
          order.push(to);
        } else if (parent.get(current) !== to && current < to) {
          closures.push([current, to]);
        }
      }
    }

    const pathToRoot = (id: AtomId) => {
      const path = [id];
      for (let up = parent.get(id); up != null; up = parent.get(up)) {
        path.push(up);
      }
      return path;
    };

    for (const [a, b] of closures) {
      const fromA = pathToRoot(a);
      const fromB = pathToRoot(b);
      const common = fromA.find((id) => fromB.includes(id))!;
      const atoms = [
        ...fromA.slice(0, fromA.indexOf(common) + 1),
        ...fromB.slice(0, fromB.indexOf(common)).reverse(),
      ];

      if (atoms.some((id) => this.ringOf.has(id))) {
        throw new Unsupported("Fused, bridged or spiro rings");
      }
      if (!atoms.every((id) => this.isCarbon(id))) {
        throw new Unsupported("Heteroatom in a ring");
      }

      const orders = atoms.map((id, i) =>
        this.order(id, atoms[(i + 1) % atoms.length]!),
      );
      const ring: Ring = {
        atoms,
        saturated: orders.every((o) => o === 1),
        // Six atoms with strictly alternating single and double bonds
        benzene:
          atoms.length === 6 &&
          orders.every(
            (o, i) => (o === 1 || o === 2) && o !== orders[(i + 1) % 6],
          ),
      };
      this.rings.push(ring);
      for (const id of atoms) {
        this.ringOf.set(id, ring);
      }
    }

    // Two identical rings bonded together form a ring assembly (biphenyl,
    // bi(cyclohexane)), which needs its own nomenclature
    for (const id of this.ringOf.keys()) {
      const ring = this.ringOf.get(id)!;
      for (const { to } of this.neighbours(id)) {
        const other = this.ringOf.get(to);
        if (
          other &&
          other !== ring &&
          other.atoms.length === ring.atoms.length &&
          other.benzene === ring.benzene &&
          other.saturated === ring.saturated
        ) {
          throw new Unsupported("Ring assembly");
        }
      }
    }
  }

  private classify() {
    // Carbons first, so an acid's –OH is known before oxygens are classified
    for (const id of this.atoms) {
      if (this.isCarbon(id)) {
        this.classifyCarbon(id);
      }
    }

    for (const id of this.atoms) {
      const element = this.element(id);
      const edges = this.neighbours(id);
      const heteroEdges = edges.filter((e) => !this.isCarbon(e.to));

      if (element === "C") {
        continue;
      }
      // Every heteroatom must hang off carbon; no O–O, N–Cl, etc.
      if (heteroEdges.length > 0 || edges.length === 0) {
        throw new Unsupported(`Unsupported ${element} environment`);
      }

      if (HALOGENS.has(element)) {
        if (edges.length !== 1 || edges[0]!.order !== 1) {
          throw new Unsupported("Unusual halogen");
        }
      } else if (element === "O") {
        // =O is checked from its carbon; –OH may belong to an acid
        if (edges.some((e) => e.order !== 1) && edges.length !== 1) {
          throw new Unsupported("Unusual oxygen");
        }
        if (
          edges.length === 1 &&
          edges[0]!.order === 1 &&
          !this.acidCarbonFor(id)
        ) {
          this.hydroxyOxygens.add(id);
        }
      } else if (element === "S") {
        if (edges.some((e) => e.order !== 1)) {
          throw new Unsupported("Thioketones and similar");
        }
        if (edges.length === 1) {
          this.thiolSulfurs.add(id);
        }
      } else if (element === "N") {
        if (edges.some((e) => e.order === 3)) {
          continue; // nitrile nitrogen, checked from its carbon
        }
        if (edges.some((e) => e.order !== 1)) {
          throw new Unsupported("Imines and similar");
        }
        this.amineNitrogens.add(id);
      } else {
        throw new Unsupported(`Element ${element}`);
      }
    }
  }

  private acidCarbonFor(oxygen: AtomId): boolean {
    const carbon = this.neighbours(oxygen)[0]!.to;
    return this.acidCarbons.has(carbon);
  }

  private classifyCarbon(id: AtomId) {
    const edges = this.neighbours(id);
    const hetero = edges.filter((e) => !this.isCarbon(e.to));
    const carbonCount = edges.length - hetero.length;
    const doubleOxygens = hetero.filter(
      (e) => e.order === 2 && this.element(e.to) === "O",
    );
    const tripleNitrogens = hetero.filter(
      (e) => e.order === 3 && this.element(e.to) === "N",
    );

    if (hetero.some((e) => e.order === 2 && this.element(e.to) !== "O")) {
      throw new Unsupported("C=N, C=S");
    }
    for (const { to } of [...doubleOxygens, ...tripleNitrogens]) {
      if (this.neighbours(to).length !== 1) {
        throw new Unsupported("Unusual carbonyl or nitrile");
      }
    }

    if (tripleNitrogens.length > 0) {
      if (hetero.length !== 1) {
        throw new Unsupported("Cyanate-like groups");
      }
      this.nitrileCarbons.add(id);
      return;
    }

    if (doubleOxygens.length === 0) {
      return;
    }
    if (doubleOxygens.length > 1) {
      throw new Unsupported("Carbon dioxide-like groups");
    }

    const others = hetero.filter((e) => e.order !== 2);
    if (others.length === 0) {
      if (this.hydrogenCount(id) > 0) {
        this.aldehydeCarbons.add(id);
      } else if (carbonCount === 2) {
        this.ketoneCarbons.add(id);
      } else {
        throw new Unsupported("Unusual carbonyl");
      }
      return;
    }

    const hydroxy = others.length === 1 ? others[0]! : undefined;
    if (
      hydroxy &&
      this.element(hydroxy.to) === "O" &&
      this.neighbours(hydroxy.to).length === 1
    ) {
      this.acidCarbons.add(id);
      return;
    }
    throw new Unsupported("Esters, amides and acyl halides");
  }
}
