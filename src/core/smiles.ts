import { connectedComponents } from "./fragments";
import {
  bondsOf,
  chargeOf,
  freeSlots,
  getAtom,
  otherAtom,
  type AtomId,
  type Bond,
  type BondId,
  type BondStereo,
  type Molecule,
  type Parity,
} from "./molecule";
import {
  bondEnds,
  heavyBondStereo,
  heavyParity,
  IMPLICIT_H,
  isEvenPermutation,
} from "./stereo";

export interface SmilesOptions {
  /** Replace stored parities for these atoms (null clears) */
  readonly parities?: ReadonlyMap<AtomId, Parity | null>;
  /** Replace stored cis/trans for these bonds (null clears) */
  readonly bondStereo?: ReadonlyMap<BondId, BondStereo | null>;
}

/**
 * SMILES for the molecule's non-hydrogen atoms, each written as a bracket
 * atom with its hydrogen count (explicit hydrogens and empty slots alike)
 * and an atom map number of its index + 1, so atoms can be matched back.
 * Stereocentres get @/@@ and stereo double bonds / and \\, and charged
 * atoms their charge. Separate pieces (ions in a salt) are joined by ".".
 * A piece made only of hydrogen (H⁺, H⁻, H₂) is written atom by atom.
 */
export function writeSmiles(
  molecule: Molecule,
  options: SmilesOptions = {},
): string {
  const index = new Map(molecule.atoms.map((atom, i) => [atom.id, i]));
  const pieces = connectedComponents(molecule);
  // Hydrogens are folded into their atom's count, unless the piece has
  // nothing else to hold them
  const written = new Set(
    pieces.flatMap((piece) => {
      const heavy = piece.filter((id) => getAtom(molecule, id).element !== "H");
      return heavy.length > 0 ? heavy : piece;
    }),
  );
  const isHeavy = (id: AtomId) => id !== IMPLICIT_H && written.has(id);
  const heavyBonds = (id: AtomId) =>
    bondsOf(molecule, id).filter((bond) => isHeavy(otherAtom(bond, id)));
  const hydrogens = (id: AtomId) =>
    freeSlots(molecule, id) +
    bondsOf(molecule, id).filter((bond) => !isHeavy(otherAtom(bond, id)))
      .length;

  const parityOf = (id: AtomId) => {
    if (options.parities?.has(id)) {
      const parity = options.parities.get(id);
      if (!parity) {
        return null;
      }
      const atom = { ...getAtom(molecule, id), parity };
      return heavyParity(withAtom(molecule, atom), id);
    }
    return heavyParity(molecule, id);
  };
  const stereoOf = (bond: Bond) => {
    if (options.bondStereo?.has(bond.id)) {
      const stereo = options.bondStereo.get(bond.id);
      return stereo ? heavyBondStereo(molecule, { ...bond, stereo }) : null;
    }
    return heavyBondStereo(molecule, bond);
  };

  // Pass 1: a depth-first tree over each piece, with ring-closure bonds
  const parent = new Map<AtomId, AtomId | null>();
  const children = new Map<AtomId, AtomId[]>();
  const ringBonds: Bond[] = [];
  const order: AtomId[][] = [];
  for (const piece of pieces) {
    const start = piece.filter(isHeavy).sort((a, b) => a - b)[0];
    if (start === undefined) {
      continue;
    }
    const visit: AtomId[] = [];
    const walk = (id: AtomId, from: AtomId | null) => {
      parent.set(id, from);
      children.set(id, []);
      visit.push(id);
      const next = heavyBonds(id)
        .map((bond) => otherAtom(bond, id))
        .sort((a, b) => a - b);
      for (const neighbour of next) {
        if (neighbour === from) {
          continue;
        }
        if (parent.has(neighbour)) {
          // Already visited and not our own child: a ring bond (seen from
          // both ends, recorded once)
          if (parent.get(neighbour) !== id) {
            const bond = heavyBonds(id).find(
              (b) => otherAtom(b, id) === neighbour,
            )!;
            if (!ringBonds.includes(bond)) {
              ringBonds.push(bond);
            }
          }
          continue;
        }
        children.get(id)!.push(neighbour);
        walk(neighbour, id);
      }
    };
    walk(start, null);
    order.push(visit);
  }

  // Which end of each ring bond is written first (opens it)
  const position = new Map(order.flat().map((id, i) => [id, i]));
  const ringsAt = new Map<AtomId, { bond: Bond; opens: boolean }[]>();
  for (const bond of ringBonds) {
    const [first, second] =
      position.get(bond.a)! < position.get(bond.b)!
        ? [bond.a, bond.b]
        : [bond.b, bond.a];
    ringsAt.set(first, [...(ringsAt.get(first) ?? []), { bond, opens: true }]);
    ringsAt.set(second, [
      ...(ringsAt.get(second) ?? []),
      { bond, opens: false },
    ]);
  }

  // Double bond stereo: a / or \\ on one tree bond at each end. Each
  // directional bond records which side of its double bond the far atom is
  const direction = new Map<Bond, "/" | "\\">();
  const treeBond = (x: AtomId, y: AtomId) =>
    parent.get(x) === y || parent.get(y) === x
      ? heavyBonds(x).find((b) => otherAtom(b, x) === y)
      : undefined;
  // "/" on a bond written p→q means q is above p
  const symbolFor = (end: AtomId, neighbour: AtomId, above: boolean) => {
    const writtenFromEnd = parent.get(neighbour) === end;
    const qAboveP = writtenFromEnd ? above : !above;
    return qAboveP ? "/" : "\\";
  };
  const sideOf = (end: AtomId, neighbour: AtomId, symbol: "/" | "\\") => {
    const writtenFromEnd = parent.get(neighbour) === end;
    const qAboveP = symbol === "/";
    return writtenFromEnd ? qAboveP : !qAboveP;
  };
  for (const bond of molecule.bonds) {
    const stereo = stereoOf(bond);
    const ends = stereo ? bondEnds(molecule, bond) : null;
    if (!stereo || !ends) {
      continue;
    }
    // Heavy substituents at each end; the reference (lowest, hydrogens as
    // 0) decides cis/trans
    const choices = (end: AtomId, other: AtomId, side: AtomId[]) => {
      const heavy = heavyBonds(end)
        .map((b) => otherAtom(b, end))
        .filter((id) => id !== other && treeBond(end, id));
      const reference = side.map((id) => (isHeavy(id) ? id : IMPLICIT_H));
      const lowest = Math.min(...reference);
      // Whether each choice is on the reference's side (true) or opposite
      return heavy.map((id) => ({ id, sameAsReference: id === lowest }));
    };
    const atA = choices(bond.a, bond.b, ends.a);
    const atB = choices(bond.b, bond.a, ends.b);
    let placed = false;
    for (const a of atA) {
      for (const b of atB) {
        if (placed) {
          break;
        }
        const bondA = treeBond(bond.a, a.id)!;
        const bondB = treeBond(bond.b, b.id)!;
        // Same side wanted for these two particular substituents?
        const referencesCis = stereo === "cis";
        const same =
          referencesCis === (a.sameAsReference === b.sameAsReference);
        const existingA = direction.get(bondA);
        const existingB = direction.get(bondB);
        const aboveA = existingA ? sideOf(bond.a, a.id, existingA) : true;
        const aboveB = same ? aboveA : !aboveA;
        if (existingB && sideOf(bond.b, b.id, existingB) !== aboveB) {
          continue;
        }
        direction.set(bondA, symbolFor(bond.a, a.id, aboveA));
        direction.set(bondB, symbolFor(bond.b, b.id, aboveB));
        placed = true;
      }
    }
  }

  // Pass 2: write it out
  const freeDigits: number[] = [];
  let nextDigit = 1;
  const digitOf = new Map<Bond, number>();
  const takeDigit = () =>
    freeDigits.sort((a, b) => a - b).shift() ?? nextDigit++;
  const digitText = (digit: number) => (digit < 10 ? `${digit}` : `%${digit}`);
  const bondSymbol = (bond: Bond) =>
    bond.order === 2
      ? "="
      : bond.order === 3
        ? "#"
        : (direction.get(bond) ?? "");

  const write = (id: AtomId): string => {
    const atom = getAtom(molecule, id);
    const from = parent.get(id) ?? null;
    const neighbourOrder: number[] = [];
    if (from !== null) {
      neighbourOrder.push(from);
    }
    const h = hydrogens(id);
    if (h > 0) {
      neighbourOrder.push(IMPLICIT_H);
    }

    let rings = "";
    for (const { bond, opens } of ringsAt.get(id) ?? []) {
      let digit: number;
      if (opens) {
        digit = takeDigit();
        digitOf.set(bond, digit);
        rings += bondSymbol(bond) + digitText(digit);
      } else {
        digit = digitOf.get(bond)!;
        freeDigits.push(digit);
        rings += digitText(digit);
      }
      neighbourOrder.push(otherAtom(bond, id));
    }
    const kids = children.get(id)!;
    neighbourOrder.push(...kids);

    let chirality = "";
    const stereo = parityOf(id);
    if (stereo && neighbourOrder.length === 4) {
      // @: looking from the first neighbour, the rest run anticlockwise
      const even = isEvenPermutation(stereo.order, neighbourOrder);
      const clockwise = (stereo.parity === "cw") === even;
      chirality = clockwise ? "@@" : "@";
    }

    const hText = h === 0 ? "" : h === 1 ? "H" : `H${h}`;
    let text = `[${atom.element}${chirality}${hText}${chargeText(chargeOf(atom))}:${index.get(id)! + 1}]${rings}`;
    kids.forEach((child, i) => {
      const bond = heavyBonds(id).find((b) => otherAtom(b, id) === child)!;
      const branch = bondSymbol(bond) + write(child);
      text += i < kids.length - 1 ? `(${branch})` : branch;
    });
    return text;
  };

  return order.map((visit) => write(visit[0]!)).join(".");
}

/** "+", "-", "+2", "-2"; empty for 0 */
function chargeText(charge: number): string {
  if (charge === 0) {
    return "";
  }
  const sign = charge > 0 ? "+" : "-";
  return Math.abs(charge) === 1 ? sign : `${sign}${Math.abs(charge)}`;
}

function withAtom(
  molecule: Molecule,
  atom: Molecule["atoms"][number],
): Molecule {
  return {
    ...molecule,
    atoms: molecule.atoms.map((a) => (a.id === atom.id ? atom : a)),
  };
}
