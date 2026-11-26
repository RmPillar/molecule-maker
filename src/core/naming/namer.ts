import { getBond, type AtomId, type BondId, type Molecule } from "../molecule";
import { connectedComponents } from "../fragments";
import { Unsupported } from "./errors";
import { ionicName } from "./ions";
import { complexMultiplier, multiplier, stem } from "./numerals";
import { Structure, type Ring, type SuffixKind } from "./structure";
import {
  alphaKey,
  enclose,
  formatLocants,
  joinSegments,
  type Segment,
} from "./text";

/**
 * Systematic IUPAC (2013 recommendations) name for a molecule, treating
 * empty bond slots as hydrogens. Covers acyclic and monocyclic carbon
 * compounds with acids, nitriles, aldehydes, ketones, alcohols, thiols,
 * amines, ethers, sulfides and halogens, their simple ions and salts (see
 * ions.ts). Returns null for anything else.
 *
 * `stereo` gives the CIP labels of specified stereocentres and double bonds
 * (from the chemistry worker); they're cited in front, "(2R,3E)-…". One
 * outside the parent chain or ring would need descriptors inside a
 * substituent, which isn't covered, so that also returns null.
 */
export function iupacName(
  molecule: Molecule,
  stereo: StereoLabels = NO_STEREO,
): string | null {
  if (molecule.atoms.length === 0) {
    return null;
  }
  const nameNeutral = (neutral: Molecule) =>
    new Namer(new Structure(neutral), neutral, stereo).name();
  try {
    const ionic =
      molecule.atoms.some((atom) => atom.charge) ||
      connectedComponents(molecule).length > 1;
    return ionic ? ionicName(molecule, nameNeutral) : nameNeutral(molecule);
  } catch (error) {
    if (error instanceof Unsupported) {
      return null;
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------

interface Prefix {
  readonly name: string;
  /** Compound or locant-bearing, so it needs enclosing marks when cited */
  readonly complex: boolean;
  /** Saturated "alkyl" form (free valence at C1), which contracts to "-oxy" */
  readonly alkyl?: boolean;
}

interface PlacedPrefix {
  readonly locant: number | "N";
  readonly prefix: Prefix;
}

/** Where a substituent group attaches to the rest of the molecule */
interface FreeValence {
  readonly atom: AtomId;
  readonly order: number;
  /** –C(=O)R groups are named as acyl ("propanoyl") */
  readonly acyl: boolean;
}

interface Context {
  /** Atoms of the structure being named (the whole molecule or one branch) */
  readonly region: ReadonlySet<AtomId>;
  /** Suffix group, for the whole molecule; substituents have none */
  readonly principal: SuffixKind | null;
  readonly freeValence: FreeValence | null;
}

interface Parent {
  readonly atoms: readonly AtomId[];
  readonly ring: Ring | null;
}

/** A parent with one particular numbering (locant = index + 1) */
interface Numbered {
  readonly parent: Parent;
  readonly atoms: readonly AtomId[];
  readonly suffixLocants: number[];
  /** 0 when naming the whole molecule */
  readonly valenceLocant: number;
  readonly enes: number[];
  readonly ynes: number[];
  readonly prefixes: PlacedPrefix[];
}

const HALOGEN_PREFIXES: Record<string, string> = {
  F: "fluoro",
  Cl: "chloro",
  Br: "bromo",
  I: "iodo",
};

const CHAIN_SUFFIXES: Record<SuffixKind, string> = {
  acid: "oic acid",
  nitrile: "nitrile",
  aldehyde: "al",
  ketone: "one",
  alcohol: "ol",
  thiol: "thiol",
  amine: "amine",
};

const RING_SUFFIXES: Record<SuffixKind, string> = {
  ...CHAIN_SUFFIXES,
  acid: "carboxylic acid",
  nitrile: "carbonitrile",
  aldehyde: "carbaldehyde",
};

// Groups whose carbon is counted in a chain and always sits at its end
const TERMINAL_KINDS = new Set<SuffixKind>(["acid", "aldehyde", "nitrile"]);

// Retained names that are preferred IUPAC names (P-65, P-66, P-63, P-62)
const RETAINED_ONE_CARBON: Partial<Record<SuffixKind, string>> = {
  acid: "formic acid",
  aldehyde: "formaldehyde",
  nitrile: "formonitrile",
};
const RETAINED_TWO_CARBON: Partial<Record<SuffixKind, string>> = {
  acid: "acetic acid",
  aldehyde: "acetaldehyde",
  nitrile: "acetonitrile",
};
const RETAINED_BENZENE: Partial<Record<SuffixKind, string>> = {
  acid: "benzoic acid",
  aldehyde: "benzaldehyde",
  nitrile: "benzonitrile",
  alcohol: "phenol",
  amine: "aniline",
};

/** CIP labels of the stereo a molecule specifies */
export interface StereoLabels {
  readonly centres: ReadonlyMap<AtomId, "R" | "S">;
  readonly bonds: ReadonlyMap<BondId, "E" | "Z">;
}

const NO_STEREO: StereoLabels = { centres: new Map(), bonds: new Map() };

class Namer {
  private branches = new Map<string, Prefix>();

  constructor(
    private s: Structure,
    private molecule: Molecule,
    private stereo: StereoLabels,
  ) {}

  name(): string {
    const context: Context = {
      region: new Set(this.s.atoms),
      principal: this.s.principalGroup,
      freeValence: null,
    };
    const best = this.best(context);
    const name = this.assemble(best, context).name;
    const descriptors = this.descriptors(best);
    return descriptors.length > 0
      ? `(${descriptors.map((d) => `${d.locant}${d.label}`).join(",")})-${name}`
      : name;
  }

  /**
   * Stereodescriptors with their locants in this numbering, in locant order
   * (P-91.2). A double bond's locant is its lower end's.
   */
  private descriptors(
    n: Numbered,
  ): { locant: number; label: "R" | "S" | "E" | "Z" }[] {
    const locantOf = (id: AtomId) => n.atoms.indexOf(id) + 1;
    const result: { locant: number; label: "R" | "S" | "E" | "Z" }[] = [];
    for (const [atomId, label] of this.stereo.centres) {
      const locant = locantOf(atomId);
      if (locant === 0) {
        throw new Unsupported("Stereocentre outside the parent");
      }
      result.push({ locant, label });
    }
    for (const [bondId, label] of this.stereo.bonds) {
      const bond = getBond(this.molecule, bondId);
      const ends = [locantOf(bond.a), locantOf(bond.b)];
      if (ends.includes(0)) {
        throw new Unsupported("Stereo double bond outside the parent");
      }
      result.push({ locant: Math.min(...ends), label });
    }
    return result.sort((a, b) => a.locant - b.locant);
  }

  /**
   * P-31.1.4.3.4: given the choice, lower locants go to Z rather than E,
   * then to R rather than S
   */
  private compareStereo(a: Numbered, b: Numbered): number {
    const rank = (n: Numbered) => {
      const found = this.descriptors(n);
      return [
        ...found.filter((d) => d.label === "Z").map((d) => d.locant),
        Infinity,
        ...found.filter((d) => d.label === "R").map((d) => d.locant),
      ];
    };
    if (this.stereo.centres.size === 0 && this.stereo.bonds.size === 0) {
      return 0;
    }
    try {
      return compareLocants(rank(a), rank(b));
    } catch {
      // Stereo outside one of the parents: the name throws for it later
      return 0;
    }
  }

  // -------------------------------------------------------------------------
  // Choosing the parent and its numbering

  private best(context: Context): Numbered {
    let best: Numbered | null = null;
    const unnameable: Numbered[] = [];

    for (const parent of this.parents(context)) {
      for (const atoms of numberings(parent)) {
        // Some candidates can't be named (e.g. a chain that leaves half a
        // triple bond as a substituent); usually a better parent exists
        let candidate: Numbered;
        try {
          candidate = this.evaluate(parent, atoms, context);
        } catch (error) {
          if (!(error instanceof Unsupported)) {
            throw error;
          }
          unnameable.push(
            this.evaluate(parent, atoms, context, { prefixes: false }),
          );
          continue;
        }
        if (!best || this.compare(candidate, best, context) < 0) {
          best = candidate;
        }
      }
    }

    // If the rightful parent was the one we couldn't name, any other choice
    // would give a wrong name
    if (
      !best ||
      unnameable.some((failed) => compareSeniority(failed, best!) <= 0)
    ) {
      throw new Unsupported("No nameable parent structure");
    }
    return best;
  }

  /** Every ring and every carbon chain the parent could be */
  private parents(context: Context): Parent[] {
    const { region, freeValence } = context;
    const parents: Parent[] = [];

    for (const ring of this.s.rings) {
      if (
        ring.atoms.every((id) => region.has(id)) &&
        (!freeValence || ring.atoms.includes(freeValence.atom))
      ) {
        parents.push({ atoms: ring.atoms, ring });
      }
    }

    // Chain carbons form a forest, so each pair of atoms has one path
    const chainable = [...region].filter((id) => this.chainable(id, context));
    const inForest = new Set(chainable);
    for (const start of chainable) {
      const previous = new Map<AtomId, AtomId | null>([[start, null]]);
      const queue = [start];
      while (queue.length > 0) {
        const current = queue.shift()!;
        for (const { to } of this.s.neighbours(current)) {
          if (inForest.has(to) && !previous.has(to)) {
            previous.set(to, current);
            queue.push(to);
          }
        }
      }
      for (const end of previous.keys()) {
        if (end < start) {
          continue;
        }
        const path: AtomId[] = [];
        for (let at: AtomId | null = end; at !== null; at = previous.get(at)!) {
          path.push(at);
        }
        if (!freeValence || path.includes(freeValence.atom)) {
          parents.push({ atoms: path, ring: null });
        }
      }
    }

    return parents;
  }

  /** Whether a carbon can be part of a parent chain in this context */
  private chainable(id: AtomId, { principal }: Context): boolean {
    if (!this.s.isCarbon(id) || this.s.ring(id)) {
      return false;
    }
    // Carboxy and cyano prefixes include their carbon
    if (this.s.acidCarbons.has(id) && principal !== "acid") {
      return false;
    }
    if (this.s.nitrileCarbons.has(id) && principal !== "nitrile") {
      return false;
    }
    return true;
  }

  /** Scores one numbering; `prefixes: false` skips naming substituents */
  private evaluate(
    parent: Parent,
    atoms: AtomId[],
    context: Context,
    { prefixes: withPrefixes = true } = {},
  ): Numbered {
    const inParent = new Set(atoms);
    const { region, principal, freeValence } = context;
    const suffixLocants: number[] = [];
    const consumed = new Set<AtomId>();
    const amineNitrogens: AtomId[] = [];

    // Suffix groups and the atoms they account for
    if (principal) {
      const groupAtoms = this.s.groupAtoms(principal);
      atoms.forEach((atom, i) => {
        const locant = i + 1;
        if (TERMINAL_KINDS.has(principal)) {
          if (!parent.ring && groupAtoms.has(atom)) {
            suffixLocants.push(locant);
            this.consumeGroup(atom, consumed);
          } else if (parent.ring) {
            for (const { to } of this.s.neighbours(atom)) {
              if (groupAtoms.has(to) && region.has(to)) {
                suffixLocants.push(locant);
                consumed.add(to);
                this.consumeGroup(to, consumed);
              }
            }
          }
        } else if (principal === "ketone") {
          if (groupAtoms.has(atom)) {
            suffixLocants.push(locant);
            consumed.add(this.s.doubleBondedOxygen(atom)!);
          }
        } else {
          for (const { to } of this.s.neighbours(atom)) {
            if (groupAtoms.has(to) && region.has(to)) {
              suffixLocants.push(locant);
              consumed.add(to);
              if (principal === "amine") {
                amineNitrogens.push(to);
              }
            }
          }
        }
      });
    }

    // Multiple bonds inside the parent (benzene's are implied)
    const enes: number[] = [];
    const ynes: number[] = [];
    if (!parent.ring?.benzene) {
      const bondCount = parent.ring ? atoms.length : atoms.length - 1;
      for (let i = 0; i < bondCount; i++) {
        const order = this.s.order(atoms[i]!, atoms[(i + 1) % atoms.length]!);
        if (order === 2) {
          enes.push(i + 1);
        } else if (order === 3) {
          ynes.push(i + 1);
        }
      }
    }

    const prefixes: PlacedPrefix[] = [];
    atoms.forEach((atom, i) => {
      if (!withPrefixes) {
        return;
      }
      for (const { to, order } of this.s.neighbours(atom)) {
        if (inParent.has(to) || !region.has(to) || consumed.has(to)) {
          continue;
        }
        // An acyl group's own =O is part of its "-oyl" ending
        if (freeValence?.acyl && atom === freeValence.atom && order === 2) {
          continue;
        }
        prefixes.push({ locant: i + 1, prefix: this.branch(to, atom, order) });
      }
    });

    // Substituents on an amine nitrogen get the locant N
    for (const nitrogen of withPrefixes ? amineNitrogens : []) {
      const carbons = this.s
        .neighbours(nitrogen)
        .filter(({ to }) => !inParent.has(to) && region.has(to));
      if (carbons.length > 0 && amineNitrogens.length > 1) {
        throw new Unsupported("N-substituted polyamines");
      }
      for (const { to } of carbons) {
        prefixes.push({ locant: "N", prefix: this.branch(to, nitrogen, 1) });
      }
    }

    return {
      parent,
      atoms,
      suffixLocants,
      valenceLocant: freeValence ? atoms.indexOf(freeValence.atom) + 1 : 0,
      enes,
      ynes,
      prefixes,
    };
  }

  /** Marks the heteroatoms of an acid, aldehyde or nitrile group as used */
  private consumeGroup(carbon: AtomId, consumed: Set<AtomId>) {
    for (const atom of [
      this.s.doubleBondedOxygen(carbon),
      this.s.hydroxyOn(carbon),
      this.s.nitrileNitrogen(carbon),
    ]) {
      if (atom !== undefined) {
        consumed.add(atom);
      }
    }
  }

  /**
   * Seniority of parents (P-44) then numbering rules (P-31.1.4, P-45),
   * applied in order. Negative when `a` is preferred.
   */
  private compare(a: Numbered, b: Numbered, context: Context): number {
    return (
      compareSeniority(a, b) ||
      a.valenceLocant - b.valenceLocant ||
      compareLocants(a.suffixLocants, b.suffixLocants) ||
      compareLocants(
        sorted([...a.enes, ...a.ynes]),
        sorted([...b.enes, ...b.ynes]),
      ) ||
      compareLocants(a.enes, b.enes) ||
      numericPrefixes(b).length - numericPrefixes(a).length ||
      compareLocants(
        sorted(numericPrefixes(a).map((p) => p.locant)),
        sorted(numericPrefixes(b).map((p) => p.locant)),
      ) ||
      compareLocants(citationOrderLocants(a), citationOrderLocants(b)) ||
      this.compareStereo(a, b) ||
      compareText(
        this.assemble(a, context).name,
        this.assemble(b, context).name,
      )
    );
  }

  // -------------------------------------------------------------------------
  // Substituent prefixes

  /** Names the branch starting at `atom`, attached to `from` by a bond of `order` */
  private branch(atom: AtomId, from: AtomId, order: number): Prefix {
    const key = `${atom}<${from}`;
    let prefix = this.branches.get(key);
    if (!prefix) {
      prefix = this.nameBranch(atom, from, order);
      this.branches.set(key, prefix);
    }
    return prefix;
  }

  private nameBranch(atom: AtomId, from: AtomId, order: number): Prefix {
    const element = this.s.element(atom);
    const onward = this.s.neighbours(atom).filter(({ to }) => to !== from);

    if (element in HALOGEN_PREFIXES) {
      return { name: HALOGEN_PREFIXES[element]!, complex: false };
    }

    if (element === "O") {
      if (order === 2) {
        return { name: "oxo", complex: false };
      }
      if (onward.length === 0) {
        return { name: "hydroxy", complex: false };
      }
      return alkoxy(this.branch(onward[0]!.to, atom, 1));
    }

    if (element === "S") {
      if (onward.length === 0) {
        return { name: "sulfanyl", complex: false };
      }
      const group = this.branch(onward[0]!.to, atom, 1);
      return {
        name: `${group.complex ? enclose(group.name) : group.name}sulfanyl`,
        complex: true,
      };
    }

    if (element === "N") {
      if (onward.length === 0) {
        return { name: "amino", complex: false };
      }
      return aminoPrefix(onward.map(({ to }) => this.branch(to, atom, 1)));
    }

    // Carbon
    if (order === 3) {
      throw new Unsupported("Ylidyne substituents");
    }
    if (this.s.nitrileCarbons.has(atom)) {
      return { name: "cyano", complex: false };
    }
    if (this.s.acidCarbons.has(atom)) {
      return { name: "carboxy", complex: false };
    }
    const otherCarbons = onward.filter(({ to }) => this.s.isCarbon(to));
    if (this.s.aldehydeCarbons.has(atom) && otherCarbons.length === 0) {
      return { name: "formyl", complex: false };
    }

    const acyl =
      order === 1 &&
      !this.s.ring(atom) &&
      this.s.doubleBondedOxygen(atom) !== undefined;
    if (acyl && otherCarbons.some(({ to }) => this.s.ring(to))) {
      throw new Unsupported("Aroyl substituents");
    }

    const context: Context = {
      region: this.branchRegion(atom, from),
      principal: null,
      freeValence: { atom, order, acyl },
    };
    const best = this.best(context);
    const { name, contracted } = this.assemble(best, context);
    return {
      name,
      complex: best.prefixes.length > 0 || /[\d(]/.test(name),
      alkyl: contracted,
    };
  }

  /** Atoms reachable from `atom` without passing through `from` */
  private branchRegion(atom: AtomId, from: AtomId): Set<AtomId> {
    const region = new Set([atom]);
    const queue = [atom];
    while (queue.length > 0) {
      for (const { to } of this.s.neighbours(queue.pop()!)) {
        if (to !== from && !region.has(to)) {
          region.add(to);
          queue.push(to);
        }
      }
    }
    return region;
  }

  // -------------------------------------------------------------------------
  // Writing the name

  private assemble(
    n: Numbered,
    context: Context,
  ): { name: string; contracted: boolean } {
    const { ring } = n.parent;
    const size = n.atoms.length;
    const kind = context.principal;
    const freeValence = context.freeValence;
    const suffixCount = n.suffixLocants.length;
    const unsaturation = n.enes.length + n.ynes.length;
    const saturatedRing = ring !== null && (ring.saturated || ring.benzene);

    let retained: string | undefined;
    let retainedTwoCarbon = false;
    if (!freeValence && kind && suffixCount === 1) {
      if (!ring && unsaturation === 0 && size === 1) {
        retained = RETAINED_ONE_CARBON[kind];
      } else if (!ring && unsaturation === 0 && size === 2) {
        retained = RETAINED_TWO_CARBON[kind];
        retainedTwoCarbon = retained !== undefined;
      } else if (ring?.benzene) {
        retained = RETAINED_BENZENE[kind];
      }
    }
    const acetyl =
      freeValence?.acyl === true && size === 2 && unsaturation === 0;

    // "propyl", "methylidene", "cyclohexyl", "phenyl": free valence implied at 1
    const contracted =
      freeValence !== null &&
      !freeValence.acyl &&
      ((!ring && unsaturation === 0 && n.valenceLocant === 1) || saturatedRing);
    const terminalSuffix = !ring && kind !== null && TERMINAL_KINDS.has(kind);

    // Locants are left out where they can only mean one thing (P-14.3.4)
    const items =
      numericPrefixes(n).length +
      (terminalSuffix ? 0 : suffixCount) +
      (freeValence && !contracted && !freeValence.acyl ? 1 : 0);
    // A substituent's attachment point breaks the parent's symmetry even when
    // its locant is implied ("2-chloroethyl", "4-hydroxyphenyl"), so it
    // counts when deciding whether the other locants are needed
    const placed = items + (contracted ? 1 : 0);
    let cite: boolean;
    let citeUnsaturation: boolean;
    if (size === 1 || retainedTwoCarbon || acetyl) {
      cite = citeUnsaturation = false;
    } else if (!ring && size === 2) {
      citeUnsaturation = false;
      cite = placed > 1;
    } else if (saturatedRing) {
      citeUnsaturation = false;
      cite = placed > 1;
    } else if (ring) {
      cite = citeUnsaturation = items > 0 || unsaturation > 1;
    } else {
      cite = citeUnsaturation = true;
    }

    const prefix = prefixText(n.prefixes, cite);

    let core: string;
    if (retained) {
      core = retained;
    } else if (acetyl) {
      core = "acetyl";
    } else if (freeValence && ring?.benzene) {
      core = "phenyl";
    } else {
      let stemText = ring?.benzene
        ? "benzene"
        : (ring ? "cyclo" : "") + stem(size);
      const segments: Segment[] = [];

      if (!ring?.benzene) {
        if (unsaturation === 0) {
          if (!contracted) {
            segments.push({ text: "ane" });
          }
        } else {
          for (const [locants, ending] of [
            [n.enes, "ene"],
            [n.ynes, "yne"],
          ] as const) {
            if (locants.length > 0) {
              segments.push({
                locants: citeUnsaturation ? formatLocants(locants) : undefined,
                text: multiplier(locants.length) + ending,
              });
            }
          }
          // Euphonic "a" before a multiplied ene/yne: buta-1,3-diene
          if ((n.enes.length || n.ynes.length) > 1) {
            stemText += "a";
          }
        }
      }

      if (kind && suffixCount > 0) {
        segments.push({
          locants:
            cite && !terminalSuffix
              ? formatLocants(n.suffixLocants)
              : undefined,
          text:
            multiplier(suffixCount) +
            (ring ? RING_SUFFIXES : CHAIN_SUFFIXES)[kind],
        });
      }

      if (freeValence) {
        const ending = freeValence.acyl
          ? "oyl"
          : freeValence.order === 2
            ? "ylidene"
            : "yl";
        segments.push({
          locants:
            cite && !contracted && !freeValence.acyl
              ? String(n.valenceLocant)
              : undefined,
          text: ending,
        });
      }

      core = joinSegments(stemText, segments);
    }

    return { name: prefix + core, contracted };
  }
}

// ---------------------------------------------------------------------------

function numberings(parent: Parent): AtomId[][] {
  const { atoms, ring } = parent;
  if (!ring) {
    return atoms.length === 1
      ? [[...atoms]]
      : [[...atoms], [...atoms].reverse()];
  }
  const result: AtomId[][] = [];
  for (let start = 0; start < atoms.length; start++) {
    for (const direction of [1, -1]) {
      result.push(
        atoms.map(
          (_, i) =>
            atoms[(start + direction * i + atoms.length * 2) % atoms.length]!,
        ),
      );
    }
  }
  return result;
}

/** Parent seniority alone: suffix groups first, then the parent itself */
function compareSeniority(a: Numbered, b: Numbered): number {
  return (
    b.suffixLocants.length - a.suffixLocants.length || compareParents(a, b)
  );
}

/** Rings beat chains; then bigger, then more multiple bonds (P-44) */
function compareParents(a: Numbered, b: Numbered): number {
  const ringA = a.parent.ring;
  const ringB = b.parent.ring;
  if (!!ringA !== !!ringB) {
    return ringA ? -1 : 1;
  }
  const multiple = (n: Numbered) =>
    n.parent.ring?.benzene ? 3 : n.enes.length + n.ynes.length;
  return (
    b.atoms.length - a.atoms.length ||
    multiple(b) - multiple(a) ||
    b.enes.length - a.enes.length
  );
}

const numericPrefixes = (n: Numbered) =>
  n.prefixes.filter(
    (p): p is PlacedPrefix & { locant: number } => p.locant !== "N",
  );

/** Prefix locants in the order the prefixes are cited (alphanumerically) */
function citationOrderLocants(n: Numbered): number[] {
  return numericPrefixes(n)
    .sort(
      (p, q) =>
        compareText(alphaKey(p.prefix.name), alphaKey(q.prefix.name)) ||
        p.locant - q.locant,
    )
    .map((p) => p.locant);
}

const sorted = (values: number[]) => [...values].sort((a, b) => a - b);

/** "Lowest locants": first point of difference wins */
function compareLocants(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      return a[i]! - b[i]!;
    }
  }
  return a.length - b.length;
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Groups identical prefixes, multiplies them and orders alphanumerically */
function prefixText(prefixes: readonly PlacedPrefix[], cite: boolean): string {
  const groups = new Map<
    string,
    { prefix: Prefix; locants: (number | "N")[] }
  >();
  for (const { locant, prefix } of prefixes) {
    const group = groups.get(prefix.name) ?? { prefix, locants: [] };
    group.locants.push(locant);
    groups.set(prefix.name, group);
  }

  return [...groups.values()]
    .sort((a, b) =>
      compareText(alphaKey(a.prefix.name), alphaKey(b.prefix.name)),
    )
    .map(({ prefix, locants }) => {
      const body = prefix.complex
        ? complexMultiplier(locants.length) + enclose(prefix.name)
        : multiplier(locants.length) + prefix.name;
      const shown = locants.filter((l) => l === "N" || cite);
      return shown.length > 0 ? `${formatLocants(shown)}-${body}` : body;
    })
    .join("-");
}

/** –O–R: methoxy, 2-methylpropoxy, phenoxy, pentyloxy, (propan-2-yl)oxy */
function alkoxy(group: Prefix): Prefix {
  if (group.name === "phenyl") {
    return { name: "phenoxy", complex: false };
  }
  if (group.alkyl && /(meth|eth|prop|but)yl$/.test(group.name)) {
    return { name: group.name.replace(/yl$/, "oxy"), complex: group.complex };
  }
  return {
    name: `${group.complex ? enclose(group.name) : group.name}oxy`,
    complex: group.complex,
  };
}

/** –NR₂: (methylamino), (dimethylamino), [ethyl(methyl)amino] */
function aminoPrefix(groups: Prefix[]): Prefix {
  const ordered = [...groups].sort((a, b) =>
    compareText(alphaKey(a.name), alphaKey(b.name)),
  );
  const show = (group: Prefix) =>
    group.complex ? enclose(group.name) : group.name;

  if (ordered.length === 2 && ordered[0]!.name === ordered[1]!.name) {
    const [group] = ordered as [Prefix];
    const name = group.complex
      ? `bis${enclose(group.name)}`
      : `di${group.name}`;
    return { name: `${name}amino`, complex: true };
  }
  const [first, ...rest] = ordered;
  return {
    name: `${show(first!)}${rest.map((g) => enclose(g.name)).join("")}amino`,
    complex: true,
  };
}
