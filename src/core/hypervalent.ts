import { isAllowedCharge } from "./elements";
import {
  bondsOf,
  chargeOf,
  freeSlots,
  getAtom,
  otherAtom,
  withCharge,
  type Bond,
  type Molecule,
} from "./molecule";

/**
 * Rewrites S=O and P=O (as PubChem and most SMILES write sulfoxides,
 * sulfates and phosphates) the way the editor builds them, S⁺–O⁻ and
 * P⁺–O⁻, since sulfur and phosphorus here never have more than four
 * bonds. Throws if an atom still has too many bonds.
 */
export function chargeSeparated(molecule: Molecule): Molecule {
  let result = molecule;
  for (const { id } of molecule.atoms) {
    while (freeSlots(result, id) < 0) {
      const centre = getAtom(result, id);
      const raised = chargeOf(centre) + 1;
      // A double bond to an otherwise unbonded, uncharged O or S
      const double = bondsOf(result, id).find((bond) => {
        const end = getAtom(result, otherAtom(bond, id));
        return (
          bond.order === 2 &&
          (end.element === "O" || end.element === "S") &&
          chargeOf(end) === 0 &&
          bondsOf(result, end.id).length === 1
        );
      });
      if (!double || !isAllowedCharge(centre.element, raised)) {
        break;
      }
      const endId = otherAtom(double, id);
      result = {
        ...result,
        atoms: result.atoms.map((atom) =>
          atom.id === id
            ? withCharge(atom, raised)
            : atom.id === endId
              ? withCharge(atom, -1)
              : atom,
        ),
        bonds: result.bonds.map((bond): Bond =>
          bond === double ? { ...bond, order: 1 } : bond,
        ),
      };
    }
  }
  const crowded = result.atoms.find((atom) => freeSlots(result, atom.id) < 0);
  if (crowded) {
    throw new Error(`Too many bonds on ${crowded.element}`);
  }
  return result;
}
