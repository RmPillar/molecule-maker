import { chargeLabel, ELEMENTS, type ElementSymbol } from "./elements";
import { connectedComponents } from "./fragments";
import {
  chargeOf,
  freeSlots,
  getAtom,
  netCharge,
  type AtomId,
  type Molecule,
} from "./molecule";

export interface FormulaPart {
  readonly symbol: ElementSymbol;
  readonly count: number;
}

/** Atom counts with empty slots counted as hydrogens */
function counts(
  molecule: Molecule,
  ids: readonly AtomId[] = molecule.atoms.map((atom) => atom.id),
): Map<ElementSymbol, number> {
  const result = new Map<ElementSymbol, number>();
  const add = (symbol: ElementSymbol, n: number) =>
    n > 0 && result.set(symbol, (result.get(symbol) ?? 0) + n);

  for (const id of ids) {
    add(getAtom(molecule, id).element, 1);
    add("H", freeSlots(molecule, id));
  }
  return result;
}

const toParts = (counted: Map<ElementSymbol, number>): FormulaPart[] =>
  [...counted].map(([symbol, count]) => ({ symbol, count }));

/** Hill order: C, then H, then the rest alphabetically (or all of it, without carbon) */
function hillOrder(parts: FormulaPart[]): FormulaPart[] {
  const hasCarbon = parts.some((p) => p.symbol === "C");
  const rank = (symbol: ElementSymbol) =>
    hasCarbon && symbol === "C" ? 0 : hasCarbon && symbol === "H" ? 1 : 2;
  return parts.sort(
    (a, b) =>
      rank(a.symbol) - rank(b.symbol) || a.symbol.localeCompare(b.symbol),
  );
}

/**
 * An inorganic ion the usual way round: its central atom first, then
 * hydrogen, then oxygen (NH₄, SO₄), or OH for hydroxide
 */
function ionOrder(parts: FormulaPart[]): FormulaPart[] {
  const onlyOH = parts.every((p) => p.symbol === "O" || p.symbol === "H");
  const rank = (symbol: ElementSymbol) =>
    symbol === "H" ? (onlyOH ? 2 : 1) : symbol === "O" ? (onlyOH ? 1 : 2) : 0;
  return parts.sort(
    (a, b) =>
      rank(a.symbol) - rank(b.symbol) || a.symbol.localeCompare(b.symbol),
  );
}

/**
 * Molecular formula in Hill order: C, then H, then the rest alphabetically
 * (or everything alphabetically when there's no carbon). A salt without
 * carbon is written ion by ion, cations first (NaCl, MgSO₄, CaCl₂), unless
 * it has several of a many-atom ion, which would need brackets.
 */
export function molecularFormula(molecule: Molecule): FormulaPart[] {
  const whole = hillOrder(toParts(counts(molecule)));
  const pieces = connectedComponents(molecule);
  if (pieces.length < 2 || whole.some((p) => p.symbol === "C")) {
    return whole;
  }

  const charge = (piece: AtomId[]) =>
    piece.reduce((sum, id) => sum + chargeOf(getAtom(molecule, id)), 0);
  const ions = new Map<string, { parts: FormulaPart[]; count: number }>();
  for (const piece of [...pieces].sort((a, b) => charge(b) - charge(a))) {
    const parts = ionOrder(toParts(counts(molecule, piece)));
    const key = `${formatFormula(parts)}:${charge(piece)}`;
    const existing = ions.get(key);
    if (existing) {
      existing.count++;
    } else {
      ions.set(key, { parts, count: 1 });
    }
  }
  const result: FormulaPart[] = [];
  for (const { parts, count } of ions.values()) {
    if (count > 1 && (parts.length > 1 || parts[0]!.count > 1)) {
      return whole;
    }
    result.push(...parts.map((p) => ({ ...p, count: p.count * count })));
  }
  return result;
}

export function formatFormula(parts: readonly FormulaPart[]): string {
  return parts
    .map(({ symbol, count }) => (count > 1 ? symbol + count : symbol))
    .join("");
}

const SUPERSCRIPTS: Record<string, string> = {
  ...Object.fromEntries([..."0123456789"].map((d, i) => [d, "⁰¹²³⁴⁵⁶⁷⁸⁹"[i]!])),
  "+": "⁺",
  "−": "⁻",
};

/** The formula as text, with its net charge raised: "C2H3O2⁻", "NaCl" */
export function formulaText(molecule: Molecule): string {
  const charge = [...chargeLabel(netCharge(molecule))]
    .map((c) => SUPERSCRIPTS[c] ?? c)
    .join("");
  return formatFormula(molecularFormula(molecule)) + charge;
}

/** Molar mass in g/mol, with empty slots counted as hydrogens */
export function molarMass(molecule: Molecule): number {
  // Electrons are too light to matter at this precision
  let mass = 0;
  for (const [symbol, count] of counts(molecule)) {
    mass += ELEMENTS[symbol].mass * count;
  }
  return mass;
}
