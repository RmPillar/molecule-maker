import { ELEMENTS, type ElementSymbol } from "./elements";
import { freeSlots, type Molecule } from "./molecule";

export interface FormulaPart {
  readonly symbol: ElementSymbol;
  readonly count: number;
}

/** Atom counts with empty slots counted as hydrogens */
function counts(molecule: Molecule): Map<ElementSymbol, number> {
  const result = new Map<ElementSymbol, number>();
  const add = (symbol: ElementSymbol, n: number) =>
    n > 0 && result.set(symbol, (result.get(symbol) ?? 0) + n);

  for (const atom of molecule.atoms) {
    add(atom.element, 1);
    add("H", freeSlots(molecule, atom.id));
  }
  return result;
}

/**
 * Molecular formula in Hill order: C, then H, then the rest alphabetically
 * (or everything alphabetically when there's no carbon).
 */
export function molecularFormula(molecule: Molecule): FormulaPart[] {
  const parts = [...counts(molecule)].map(([symbol, count]) => ({
    symbol,
    count,
  }));
  const hasCarbon = parts.some((p) => p.symbol === "C");
  const rank = (symbol: ElementSymbol) =>
    hasCarbon && symbol === "C" ? 0 : hasCarbon && symbol === "H" ? 1 : 2;

  return parts.sort(
    (a, b) =>
      rank(a.symbol) - rank(b.symbol) || a.symbol.localeCompare(b.symbol),
  );
}

export function formatFormula(parts: readonly FormulaPart[]): string {
  return parts
    .map(({ symbol, count }) => (count > 1 ? symbol + count : symbol))
    .join("");
}

/** Molar mass in g/mol, with empty slots counted as hydrogens */
export function molarMass(molecule: Molecule): number {
  let mass = 0;
  for (const [symbol, count] of counts(molecule)) {
    mass += ELEMENTS[symbol].mass * count;
  }
  return mass;
}
