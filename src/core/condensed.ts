import { isAllowedCharge, valenceFor, type ElementSymbol } from "./elements";

// Typed formulas: condensed structural formulas (CH3CH2OH, (CH3)2CHCOOH,
// CH2=CHCH3) read into SMILES, and any formula totalled up into a molecular
// formula (C3H8) for looking up the best-known compound with it.

type Symbol = ElementSymbol | "Ph";

interface AtomItem {
  readonly kind: "atom";
  readonly element: Symbol;
  /** Hydrogens written on this atom */
  h: number;
  /** Bond to the atom before, when written (-, =, ≡) */
  readonly bond?: 1 | 2 | 3;
}

interface GroupItem {
  readonly kind: "group";
  readonly items: Item[];
  readonly count: number;
}

type Item = AtomItem | GroupItem;

interface Parsed {
  readonly items: Item[];
  /** Net charge written at the end ("NH4+", "SO4 2-") */
  readonly charge: number;
}

const METALS = new Set<Symbol>(["Na", "K", "Mg", "Ca"]);
const METAL_CHARGE: Partial<Record<Symbol, number>> = {
  Na: 1,
  K: 1,
  Mg: 2,
  Ca: 2,
};
// Two-letter symbols first, so "Cl" isn't read as C then l
const SYMBOLS: readonly ElementSymbol[] = [
  "Cl",
  "Br",
  "Na",
  "Mg",
  "Ca",
  "C",
  "H",
  "N",
  "O",
  "F",
  "P",
  "S",
  "I",
  "K",
];
const SUBSCRIPTS = "₀₁₂₃₄₅₆₇₈₉";
const SUPERSCRIPTS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/**
 * Digits as plain text, triple bonds as #, no spaces. A charge set apart
 * (by a space, ^ or superscript: "SO4 2-", "SO₄²⁻") is marked with ^.
 */
function normalise(text: string): string {
  const spaced = text
    .trim()
    .replace(/\s+(?=[\d⁰-⁹¹²³]?[+\-−⁺⁻][\d⁰-⁹¹²³]?$)/, "^");
  let superscript = false;
  return [...spaced.replace(/\s+/g, "")]
    .map((c) => {
      const raised = SUPERSCRIPTS.includes(c) || c === "⁺" || c === "⁻";
      const mark = raised && !superscript ? "^" : "";
      superscript = raised;
      if (SUBSCRIPTS.includes(c)) return String(SUBSCRIPTS.indexOf(c));
      if (SUPERSCRIPTS.includes(c)) return mark + SUPERSCRIPTS.indexOf(c);
      if (c === "⁺") return mark + "+";
      if (c === "⁻") return mark + "-";
      if (c === "−") return "-";
      if (c === "≡") return "#";
      if (c === "[" || c === "{") return "(";
      if (c === "]" || c === "}") return ")";
      return c;
    })
    .join("")
    .replace(/\^+/g, "^");
}

/**
 * Ways to split off a trailing charge, likeliest first. "NH4+" could be
 * NH₄⁺ or NH⁴⁺ and "CO32-" CO₃²⁻ or CO₃₂⁻, so both are offered; a charge
 * set apart ("CO3^2-") is certain.
 */
function splitCharge(text: string): { body: string; charge: number }[] {
  const sign = (c: string) => (c === "+" ? 1 : -1);
  const marked = /\^(?:(\d)([+-])|([+-])(\d)?)$/.exec(text);
  if (marked) {
    const charge = marked[2]
      ? sign(marked[2]) * Number(marked[1])
      : sign(marked[3]!) * Number(marked[4] ?? 1);
    return [{ body: text.slice(0, marked.index), charge }];
  }
  const readings = [{ body: text, charge: 0 }];
  // Sign last ("NH4+") or digit last ("CO3-2"); a lone sign at the very
  // start is nothing
  const signLast = /([+-])(\d)?$/.exec(text);
  if (signLast && signLast.index > 0) {
    readings.unshift({
      body: text.slice(0, signLast.index),
      charge: sign(signLast[1]!) * Number(signLast[2] ?? 1),
    });
    const digitSign = /(\d)([+-])$/.exec(text);
    if (digitSign && digitSign.index > 0) {
      readings.splice(1, 0, {
        body: text.slice(0, digitSign.index),
        charge: sign(digitSign[2]!) * Number(digitSign[1]),
      });
    }
  }
  return readings;
}

/** The ways the formula can be read (see `splitCharge`), likeliest first */
function parse(text: string): Parsed[] {
  return splitCharge(normalise(text)).flatMap(({ body, charge }) => {
    const items = read(body);
    return items ? [{ items, charge }] : [];
  });
}

/** Reads a formula into atoms and bracketed groups; null if it can't */
function read(body: string): Item[] | null {
  if (body === "") {
    return null;
  }
  let at = 0;

  const number = () => {
    const match = /^\d+/.exec(body.slice(at));
    if (!match) {
      return 1;
    }
    at += match[0].length;
    return Number(match[0]);
  };

  const sequence = (closing: boolean): Item[] | null => {
    const items: Item[] = [];
    // Hydrogens written before their atom ("HCOOH", "HOCH2")
    let pendingH = 0;
    let bond: 1 | 2 | 3 | undefined;
    const lastAtom = () => {
      const last = items[items.length - 1];
      return last?.kind === "atom" ? last : null;
    };

    while (at < body.length) {
      const c = body[at]!;
      if (c === ")") {
        if (!closing) {
          return null;
        }
        break;
      }
      if (c === "-" || c === "=" || c === "#") {
        if (bond !== undefined) {
          return null;
        }
        bond = c === "-" ? 1 : c === "=" ? 2 : 3;
        at++;
        continue;
      }
      if (c === "(") {
        at++;
        const inner = sequence(true);
        if (!inner || body[at] !== ")" || inner.length === 0) {
          return null;
        }
        at++;
        // A bond before the group goes to each copy's first atom
        const head = inner[0]!;
        if (bond !== undefined) {
          if (head.kind !== "atom" || head.bond !== undefined) {
            return null;
          }
          inner[0] = { ...head, bond };
        }
        items.push({ kind: "group", items: inner, count: number() });
        bond = undefined;
        continue;
      }
      // Phenyl, written out or abbreviated
      if (body.startsWith("C6H5", at) || body.startsWith("Ph", at)) {
        at += body.startsWith("Ph", at) ? 2 : 4;
        items.push({ kind: "atom", element: "Ph", h: 0, bond });
        bond = undefined;
        continue;
      }
      const symbol = SYMBOLS.find((s) => body.startsWith(s, at));
      if (!symbol) {
        return null;
      }
      at += symbol.length;
      const count = number();
      if (symbol === "H") {
        if (bond !== undefined) {
          return null;
        }
        const atom = lastAtom();
        if (atom) {
          atom.h += count;
        } else {
          pendingH += count;
        }
        continue;
      }
      for (let i = 0; i < count; i++) {
        items.push({
          kind: "atom",
          element: symbol,
          h: i === 0 ? pendingH : 0,
          bond: i === 0 ? bond : undefined,
        });
      }
      pendingH = 0;
      bond = undefined;
    }

    if (bond !== undefined) {
      return null;
    }
    // Hydrogens with no atom to go on: only a group like "(H)" or "H2"
    if (pendingH > 0) {
      const atom = lastAtom();
      if (!atom) {
        return null;
      }
      atom.h += pendingH;
    }
    return items;
  };

  const items = sequence(false);
  return items && at === body.length ? items : null;
}

/**
 * Totals a formula's atoms, in Hill order ("CH3CH2OH" → "C2H6O"), for
 * searching by molecular formula; null if it isn't a formula
 */
export function molecularFormulaOf(text: string): string | null {
  // Charges don't change the formula, so the first reading will do
  const parsed = parse(text)[0];
  if (!parsed) {
    return null;
  }
  const counts = new Map<string, number>();
  const add = (symbol: string, n: number) =>
    n > 0 && counts.set(symbol, (counts.get(symbol) ?? 0) + n);
  const visit = (items: Item[], times: number) => {
    for (const item of items) {
      if (item.kind === "group") {
        visit(item.items, times * item.count);
      } else if (item.element === "Ph") {
        add("C", 6 * times);
        add("H", (5 + item.h) * times);
      } else {
        add(item.element, times);
        add("H", item.h * times);
      }
    }
  };
  visit(parsed.items, 1);

  const hasCarbon = counts.has("C");
  const rank = (s: string) =>
    hasCarbon && s === "C" ? 0 : hasCarbon && s === "H" ? 1 : 2;
  return [...counts]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([symbol, n]) => (n > 1 ? `${symbol}${n}` : symbol))
    .join("");
}

/** A placed atom; its parent comes before it, as in a depth-first walk */
interface Node {
  readonly element: Symbol;
  readonly h: number;
  /** Index of the atom it bonds to, or −1 for the first atom */
  readonly parent: number;
  readonly bond?: 1 | 2 | 3;
}

// Gives up on formulas whose structure would take too long to work out
const MAX_STEPS = 50_000;

/** Bond slots at a charge, or null if the element can't take that charge */
function slots(element: Symbol, charge: number): number | null {
  if (element === "Ph") {
    return charge === 0 ? 1 : null;
  }
  return isAllowedCharge(element, charge) ? valenceFor(element, charge) : null;
}

const maxSlots = (element: Symbol) =>
  Math.max(...[-2, -1, 0, 1, 2].map((c) => slots(element, c) ?? 0));

// Where a charge most likely sits, most likely first
const NEGATIVE_FIRST: readonly Symbol[] = [
  "O",
  "S",
  "N",
  "F",
  "Cl",
  "Br",
  "I",
  "C",
];
const POSITIVE_FIRST: readonly Symbol[] = ["N", "P", "S", "O", "C"];

/** Ways to spread a net charge over the atoms, likeliest first */
function chargings(
  nodes: readonly Node[],
  charge: number,
  onCarbon: boolean,
): number[][] {
  const none = nodes.map(() => 0);
  if (charge === 0) {
    return [none];
  }
  const sign = Math.sign(charge);
  const preference = sign < 0 ? NEGATIVE_FIRST : POSITIVE_FIRST;
  const order = nodes
    .map((_, i) => i)
    .filter(
      (i) =>
        preference.includes(nodes[i]!.element) &&
        (onCarbon || nodes[i]!.element !== "C"),
    )
    .sort(
      (a, b) =>
        preference.indexOf(nodes[a]!.element) -
          preference.indexOf(nodes[b]!.element) || a - b,
    );
  const result: number[][] = [];
  const set = (pairs: [number, number][]) => {
    const charges = [...none];
    for (const [i, c] of pairs) {
      charges[i] = c;
    }
    result.push(charges);
  };
  if (Math.abs(charge) === 1) {
    order.forEach((i) => set([[i, sign]]));
  } else if (Math.abs(charge) === 2) {
    order.forEach((i, k) =>
      order.slice(k + 1).forEach((j) =>
        set([
          [i, sign],
          [j, sign],
        ]),
      ),
    );
    order.forEach((i) => set([[i, charge]]));
  }
  return result;
}

/**
 * Bond orders that give every atom exactly its valence (each bond's order
 * follows from the atoms beyond it), or null if there aren't any
 */
function bondOrders(
  nodes: readonly Node[],
  charges: number[],
): number[] | null {
  const remaining: number[] = [];
  for (const [i, node] of nodes.entries()) {
    const available = slots(node.element, charges[i]!);
    if (available === null) {
      return null;
    }
    remaining.push(available - node.h);
  }
  const orders = nodes.map(() => 0);
  for (let i = nodes.length - 1; i >= 0; i--) {
    const { parent, bond } = nodes[i]!;
    const order = remaining[i]!;
    if (parent < 0) {
      if (order !== 0) {
        return null;
      }
      continue;
    }
    if (order < 1 || order > 3 || (bond !== undefined && bond !== order)) {
      return null;
    }
    orders[i] = order;
    remaining[parent]! -= order;
  }
  return orders;
}

/** Groups written before their atom ("(CH3)3COH") go after it instead */
function leadingGroupsLast(items: Item[]): Item[] {
  const moved = items.map((item) =>
    item.kind === "group"
      ? { ...item, items: leadingGroupsLast(item.items) }
      : item,
  );
  const atom = moved.findIndex((item) => item.kind === "atom");
  const first = moved[atom];
  if (atom <= 0 || first?.kind !== "atom" || first.bond !== undefined) {
    return moved;
  }
  return [first, ...moved.slice(0, atom), ...moved.slice(atom + 1)];
}

/**
 * Works out the structure: atoms are written in order, each bonded to the
 * one before it or, once that one is full, to an atom further back (so
 * CH3COOH is CH3–C(=O)–OH). Brackets are side groups (CH(OH)) or repeats
 * ((CH2)4). The likeliest reading is tried first.
 */
function solve(items: Item[], charge: number, onCarbon: boolean) {
  const nodes: Node[] = [];
  let steps = 0;

  const roomOn = (index: number) => {
    const node = nodes[index]!;
    const bonds =
      nodes.filter((n) => n.parent === index).length +
      (node.parent >= 0 ? 1 : 0);
    return bonds + node.h < maxSlots(node.element);
  };

  function* sequence(
    items: Item[],
    i: number,
    path: number[],
    anchored: boolean,
  ): Generator<number[]> {
    if (++steps > MAX_STEPS) {
      return;
    }
    if (i === items.length) {
      yield path;
      return;
    }
    const item = items[i]!;
    // A group's first atom bonds to the atom just before the group
    const pinned = anchored && i === 0;

    if (item.kind === "group") {
      if (path.length > 0) {
        // Side groups, all on the atom before
        const placed = copies(item, 0, path, path, true);
        while (!placed.next().done) {
          yield* sequence(items, i + 1, path, anchored);
        }
      }
      // Repeats, one after another
      for (const end of copies(item, 0, path, path, false)) {
        yield* sequence(items, i + 1, end, anchored);
      }
      return;
    }

    if (item.h > maxSlots(item.element)) {
      return;
    }
    const parents =
      path.length === 0
        ? [-1]
        : pinned || item.bond !== undefined
          ? [path[path.length - 1]!]
          : [...path].reverse();
    for (const parent of parents) {
      if (parent >= 0 && !roomOn(parent)) {
        continue;
      }
      nodes.push({ element: item.element, h: item.h, parent, bond: item.bond });
      const at = nodes.length - 1;
      const next =
        parent < 0 ? [at] : [...path.slice(0, path.indexOf(parent) + 1), at];
      yield* sequence(items, i + 1, next, anchored);
      nodes.pop();
    }
  }

  function* copies(
    group: GroupItem,
    k: number,
    path: number[],
    base: number[],
    side: boolean,
  ): Generator<number[]> {
    if (k === group.count) {
      yield path;
      return;
    }
    for (const end of sequence(group.items, 0, side ? base : path, true)) {
      yield* copies(group, k + 1, end, base, side);
    }
  }

  // Each step leaves `nodes` holding one complete reading
  const readings = sequence(items, 0, [], false);
  while (!readings.next().done) {
    for (const charges of chargings(nodes, charge, onCarbon)) {
      const orders = bondOrders(nodes, charges);
      if (orders) {
        return { nodes: [...nodes], charges, orders };
      }
    }
  }
  return null;
}

function chargeText(charge: number): string {
  if (charge === 0) {
    return "";
  }
  const sign = charge > 0 ? "+" : "-";
  return Math.abs(charge) === 1 ? sign : `${sign}${Math.abs(charge)}`;
}

/**
 * SMILES for a condensed structural formula ("CH3CH2OH" → [CH3][CH2][OH]),
 * or null if it can't be read as one. Every hydrogen must be written, so a
 * molecular formula like C3H8 doesn't read as a structure (see
 * `molecularFormulaOf`). Na, K, Mg and Ca become separate ions
 * ("CH3COONa" is sodium acetate), and a charge can follow ("NH4+").
 */
export function condensedSmiles(text: string): string | null {
  for (const { items, charge } of parse(text)) {
    const metals: ElementSymbol[] = [];
    const rest: Item[] = [];
    for (const item of items) {
      if (item.kind === "atom" && METALS.has(item.element) && item.h === 0) {
        metals.push(item.element as ElementSymbol);
      } else {
        rest.push(item);
      }
    }
    if (rest.length === 0) {
      continue;
    }
    const metalCharge = metals.reduce((sum, m) => sum + METAL_CHARGE[m]!, 0);
    // A charge goes on carbon only if nothing else will take it
    for (const onCarbon of [false, true]) {
      const solved = solve(
        leadingGroupsLast(rest),
        charge - metalCharge,
        onCarbon,
      );
      if (solved) {
        return smilesFor(solved, metals);
      }
    }
  }
  return null;
}

function smilesFor(
  solved: NonNullable<ReturnType<typeof solve>>,
  metals: readonly ElementSymbol[],
): string {
  const { nodes, charges, orders } = solved;
  const children = nodes.map((_, i) =>
    nodes.flatMap((node, j) => (node.parent === i ? [j] : [])),
  );
  const bondText = (order: number) =>
    order === 2 ? "=" : order === 3 ? "#" : "";
  const write = (i: number): string => {
    const { element, h } = nodes[i]!;
    const atom =
      element === "Ph"
        ? "c1ccccc1"
        : `[${element}${h > 0 ? `H${h > 1 ? h : ""}` : ""}${chargeText(charges[i]!)}]`;
    const kids = children[i]!;
    return (
      atom +
      kids
        .map((child, k) => {
          const branch = bondText(orders[child]!) + write(child);
          return k < kids.length - 1 ? `(${branch})` : branch;
        })
        .join("")
    );
  };
  return [
    write(0),
    ...metals.map((m) => `[${m}${chargeText(METAL_CHARGE[m]!)}]`),
  ].join(".");
}
