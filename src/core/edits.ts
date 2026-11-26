import {
  allowedCharges,
  chargeLabel,
  ELEMENTS,
  isAllowedCharge,
  valenceFor,
  type ElementSymbol,
} from "./elements";
import { pieceOf, removalFragments } from "./fragments";
import {
  attachedHydrogens,
  bondBetween,
  chargeOf,
  freeSlots,
  getAtom,
  getBond,
  newAtom,
  otherAtom,
  type Atom,
  type AtomId,
  type Bond,
  type BondId,
  type BondOrder,
  type BondStereo,
  type Molecule,
  type Parity,
  valenceOf,
  withBondStereo,
  withCharge,
  withParity,
} from "./molecule";
import { RING_TEMPLATES, type RingKind } from "./rings";
import { canHaveBondStereo, canHaveParity, carryStereo } from "./stereo";

/** Whether an edit is allowed, and if not, a reason to show the user */
export type Availability = { ok: true } | { ok: false; reason: string };

const OK: Availability = { ok: true };

export class EditError extends Error {}

function assertAvailable(availability: Availability) {
  if (!availability.ok) {
    throw new EditError(availability.reason);
  }
}

function elementName(molecule: Molecule, atomId: AtomId) {
  return ELEMENTS[getAtom(molecule, atomId).element].name;
}

// Mutable working copy used inside a single edit
class Draft {
  atoms: Atom[];
  bonds: Bond[];
  nextId: number;

  constructor(private readonly original: Molecule) {
    const molecule = original;
    this.atoms = [...molecule.atoms];
    this.bonds = [...molecule.bonds];
    this.nextId = molecule.nextId;
  }

  addAtom(element: ElementSymbol): AtomId {
    const id = this.nextId++;
    this.atoms.push(newAtom(id, element));
    return id;
  }

  addBond(a: AtomId, b: AtomId, order: BondOrder): BondId {
    const id = this.nextId++;
    this.bonds.push({ id, a, b, order });
    return id;
  }

  setElement(id: AtomId, element: ElementSymbol, charge = 0) {
    this.atoms = this.atoms.map((atom) =>
      atom.id === id ? withCharge({ ...atom, element }, charge) : atom,
    );
  }

  removeAtoms(ids: ReadonlySet<AtomId>) {
    this.atoms = this.atoms.filter((atom) => !ids.has(atom.id));
    this.bonds = this.bonds.filter(
      (bond) => !ids.has(bond.a) && !ids.has(bond.b),
    );
  }

  finish(): Molecule {
    // Stereo follows the edit: kept where the shape survives, dropped where
    // it can't
    return carryStereo(this.original, {
      atoms: this.atoms,
      bonds: this.bonds,
      nextId: this.nextId,
    });
  }
}

// ---------------------------------------------------------------------------
// Adding atoms and rings. New pieces always attach with a single bond.

export function checkAddAtom(
  molecule: Molecule,
  parentId: AtomId,
): Availability {
  return freeSlots(molecule, parentId) >= 1
    ? OK
    : {
        ok: false,
        reason: `${elementName(molecule, parentId)} has no free bond slots`,
      };
}

export function addAtom(
  molecule: Molecule,
  parentId: AtomId,
  element: ElementSymbol,
): { molecule: Molecule; atomId: AtomId } {
  assertAvailable(checkAddAtom(molecule, parentId));

  const draft = new Draft(molecule);
  const atomId = draft.addAtom(element);
  draft.addBond(parentId, atomId, 1);

  return { molecule: draft.finish(), atomId };
}

export function checkAddRing(
  molecule: Molecule,
  parentId: AtomId,
): Availability {
  return checkAddAtom(molecule, parentId);
}

/** Adds a carbon ring, bonded to the parent through its first atom */
export function addRing(
  molecule: Molecule,
  parentId: AtomId,
  kind: RingKind,
): { molecule: Molecule; atomIds: AtomId[] } {
  assertAvailable(checkAddRing(molecule, parentId));

  const { bondOrders } = RING_TEMPLATES[kind];
  const draft = new Draft(molecule);
  const atomIds = bondOrders.map(() => draft.addAtom("C"));

  bondOrders.forEach((order, i) => {
    draft.addBond(atomIds[i]!, atomIds[(i + 1) % atomIds.length]!, order);
  });
  draft.addBond(parentId, atomIds[0]!, 1);

  return { molecule: draft.finish(), atomIds };
}

// ---------------------------------------------------------------------------
// Removing atoms

export type RemovalPlan =
  /** Safe to remove straight away; `removed` lists every atom that goes */
  | { kind: "direct"; removed: AtomId[] }
  /** The molecule would split: the user must pick a fragment to keep */
  | { kind: "choose"; fragments: AtomId[][] };

/**
 * Hydrogens that only hang off the removed atom go with it. If more than one
 * other piece would be left, the user has to choose which to keep.
 */
export function planRemoval(molecule: Molecule, atomId: AtomId): RemovalPlan {
  const { fragments, orphanedHydrogens } = removalFragments(molecule, atomId);

  if (fragments.length > 1) {
    return { kind: "choose", fragments };
  }

  return { kind: "direct", removed: [atomId, ...orphanedHydrogens] };
}

/**
 * Removes an atom. When the plan is "choose", `keepAtomId` must be any atom
 * in the fragment to keep; every other fragment is removed too.
 */
export function removeAtom(
  molecule: Molecule,
  atomId: AtomId,
  keepAtomId?: AtomId,
): { molecule: Molecule; removed: AtomId[] } {
  const plan = planRemoval(molecule, atomId);
  let removed: AtomId[];

  if (plan.kind === "direct") {
    removed = plan.removed;
  } else {
    if (keepAtomId === undefined) {
      throw new EditError("Choose which part of the molecule to keep");
    }
    const kept = plan.fragments.find((fragment) =>
      fragment.includes(keepAtomId),
    );
    if (!kept) {
      throw new EditError(`Atom ${keepAtomId} is not in a remaining fragment`);
    }
    // Only the atom's own piece loses the other side; separate ions stay
    const keptIds = new Set(kept);
    removed = pieceOf(molecule, atomId).filter((id) => !keptIds.has(id));
  }

  const draft = new Draft(molecule);
  draft.removeAtoms(new Set(removed));

  return { molecule: draft.finish(), removed };
}

// ---------------------------------------------------------------------------
// Replacing an atom

/** Slots an atom's bonds take up, not counting bonds to hydrogens */
function heavySlots(molecule: Molecule, atomId: AtomId) {
  const hydrogens = new Set(attachedHydrogens(molecule, atomId));
  return molecule.bonds
    .filter((bond) => bond.a === atomId || bond.b === atomId)
    .filter((bond) => !hydrogens.has(otherAtom(bond, atomId)))
    .reduce((sum, bond) => sum + bond.order, 0);
}

/** A replaced atom keeps its charge if the new element allows it */
function replacementCharge(
  molecule: Molecule,
  atomId: AtomId,
  element: ElementSymbol,
) {
  const charge = chargeOf(getAtom(molecule, atomId));
  return isAllowedCharge(element, charge) ? charge : 0;
}

/**
 * An atom can become another element if the new one has room for its bonds
 * to other heavy atoms. Hydrogens that no longer fit are removed.
 */
export function checkReplaceAtom(
  molecule: Molecule,
  atomId: AtomId,
  element: ElementSymbol,
): Availability {
  const current = getAtom(molecule, atomId).element;
  const { name } = ELEMENTS[element];
  if (current === element) {
    return { ok: false, reason: `This is already ${name.toLowerCase()}` };
  }
  const valence = valenceFor(
    element,
    replacementCharge(molecule, atomId, element),
  );
  const needed = heavySlots(molecule, atomId);
  if (needed > valence) {
    const plural = valence === 1 ? "bond" : "bonds";
    return {
      ok: false,
      reason: `${name} can only form ${valence} ${plural}; this atom needs ${needed}`,
    };
  }
  return OK;
}

export function replaceAtom(
  molecule: Molecule,
  atomId: AtomId,
  element: ElementSymbol,
): { molecule: Molecule; removed: AtomId[] } {
  assertAvailable(checkReplaceAtom(molecule, atomId, element));

  const charge = replacementCharge(molecule, atomId, element);
  const room = valenceFor(element, charge) - heavySlots(molecule, atomId);
  const removed = attachedHydrogens(molecule, atomId)
    .sort((a, b) => b - a) // newest first
    .slice(room);

  const draft = new Draft(molecule);
  draft.setElement(atomId, element, charge);
  draft.removeAtoms(new Set(removed));

  return { molecule: draft.finish(), removed };
}

// ---------------------------------------------------------------------------
// Charges

/**
 * An atom's charge sets how many bonds it makes (see elements.ts). Lowering
 * that removes hydrogens if needed, like raising a bond order; it's refused
 * if its bonds to other heavy atoms would no longer fit.
 */
export function checkCharge(
  molecule: Molecule,
  atomId: AtomId,
  charge: number,
): Availability {
  const { element } = getAtom(molecule, atomId);
  const { name } = ELEMENTS[element];
  if (!isAllowedCharge(element, charge)) {
    const allowed = allowedCharges(element);
    return {
      ok: false,
      reason:
        allowed.length === 1
          ? `${name} is always ${chargeLabel(allowed[0]!) || "uncharged"}`
          : `${name} can't have a charge of ${chargeLabel(charge)}`,
    };
  }
  const valence = valenceFor(element, charge);
  const needed = heavySlots(molecule, atomId);
  if (needed > valence) {
    const label = chargeLabel(charge) || "uncharged";
    const plural = valence === 1 ? "bond" : "bonds";
    return {
      ok: false,
      reason: `${name} ${label} can only form ${valence} ${plural}; this atom needs ${needed}`,
    };
  }
  return OK;
}

export function setCharge(
  molecule: Molecule,
  atomId: AtomId,
  charge: number,
): { molecule: Molecule; removed: AtomId[] } {
  assertAvailable(checkCharge(molecule, atomId, charge));

  const { element } = getAtom(molecule, atomId);
  const room = valenceFor(element, charge) - heavySlots(molecule, atomId);
  const removed = attachedHydrogens(molecule, atomId)
    .sort((a, b) => b - a) // newest first
    .slice(room);

  const draft = new Draft(molecule);
  draft.atoms = draft.atoms.map((atom) =>
    atom.id === atomId ? withCharge(atom, charge) : atom,
  );
  draft.removeAtoms(new Set(removed));

  return { molecule: draft.finish(), removed };
}

/**
 * Adds an atom on its own, as a separate piece (e.g. a metal ion beside a
 * molecule to make a salt). Metals get their fixed charge.
 */
export function addSeparateAtom(
  molecule: Molecule,
  element: ElementSymbol,
  charge?: number,
): { molecule: Molecule; atomId: AtomId } {
  const draft = new Draft(molecule);
  const atomId = draft.addAtom(element);
  if (charge !== undefined) {
    if (!isAllowedCharge(element, charge)) {
      throw new EditError(
        `${ELEMENTS[element].name} can't have a charge of ${chargeLabel(charge)}`,
      );
    }
    draft.atoms = draft.atoms.map((atom) =>
      atom.id === atomId ? withCharge(atom, charge) : atom,
    );
  }
  return { molecule: draft.finish(), atomId };
}

// ---------------------------------------------------------------------------
// Attaching another molecule

/**
 * Whether an atom can take a bond to another molecule: it needs a free slot,
 * or a hydrogen to give up (like swapping an H for a new piece on a kit).
 */
export function checkAttach(molecule: Molecule, atomId: AtomId): Availability {
  return freeSlots(molecule, atomId) >= 1 ||
    attachedHydrogens(molecule, atomId).length > 0
    ? OK
    : {
        ok: false,
        reason: `${elementName(molecule, atomId)} has no free slots or hydrogens to swap`,
      };
}

/** The newest hydrogen to remove from `atomId`, if it has no free slot */
function hydrogenToSwap(molecule: Molecule, atomId: AtomId): AtomId[] {
  if (freeSlots(molecule, atomId) >= 1) {
    return [];
  }
  const newest = Math.max(...attachedHydrogens(molecule, atomId));
  return [newest];
}

/**
 * Adds `incoming` (whose ids must all be past `molecule`'s) and bonds its
 * `targetId` to `anchorId` with a single bond.
 */
export function attachMolecule(
  molecule: Molecule,
  anchorId: AtomId,
  incoming: Molecule,
  targetId: AtomId,
): { molecule: Molecule; removed: AtomId[] } {
  assertAvailable(checkAttach(molecule, anchorId));
  assertAvailable(checkAttach(incoming, targetId));
  if (incoming.atoms.some((atom) => atom.id < molecule.nextId)) {
    throw new EditError("The molecule being attached reuses existing ids");
  }

  const removed = [
    ...hydrogenToSwap(molecule, anchorId),
    ...hydrogenToSwap(incoming, targetId),
  ];
  const draft = new Draft(molecule);
  draft.atoms.push(...incoming.atoms);
  draft.bonds.push(...incoming.bonds);
  draft.nextId = Math.max(molecule.nextId, incoming.nextId);
  draft.removeAtoms(new Set(removed));
  draft.addBond(anchorId, targetId, 1);

  return { molecule: draft.finish(), removed };
}

// ---------------------------------------------------------------------------
// Bonding two atoms already in the molecule (e.g. to close a ring)

export function checkConnect(
  molecule: Molecule,
  a: AtomId,
  b: AtomId,
): Availability {
  if (a === b) {
    return { ok: false, reason: "An atom can't bond to itself" };
  }
  if (bondBetween(molecule, a, b)) {
    return {
      ok: false,
      reason: "These atoms are already bonded; click the bond to change it",
    };
  }
  const first = checkAttach(molecule, a);
  return first.ok ? checkAttach(molecule, b) : first;
}

/** Atoms that `atomId` could bond to */
export function connectableAtoms(molecule: Molecule, atomId: AtomId): AtomId[] {
  if (!checkAttach(molecule, atomId).ok) {
    return [];
  }
  return molecule.atoms
    .map((atom) => atom.id)
    .filter((id) => checkConnect(molecule, atomId, id).ok);
}

/**
 * Bonds two atoms with a single bond. An atom without a free slot gives up
 * its newest hydrogen to make room.
 */
export function connectAtoms(
  molecule: Molecule,
  a: AtomId,
  b: AtomId,
): { molecule: Molecule; removed: AtomId[] } {
  assertAvailable(checkConnect(molecule, a, b));

  const removed = [
    ...hydrogenToSwap(molecule, a),
    ...hydrogenToSwap(molecule, b),
  ];
  const draft = new Draft(molecule);
  draft.removeAtoms(new Set(removed));
  draft.addBond(a, b, 1);

  return { molecule: draft.finish(), removed };
}

/**
 * A bond can be removed if its atoms stay joined another way, i.e. it's in a
 * ring. Removing any other bond would split the molecule; removing an atom
 * handles that.
 */
export function checkRemoveBond(
  molecule: Molecule,
  bondId: BondId,
): Availability {
  const bond = getBond(molecule, bondId);
  const without = {
    ...molecule,
    bonds: molecule.bonds.filter((b) => b.id !== bondId),
  };
  return pieceOf(without, bond.a).includes(bond.b)
    ? OK
    : {
        ok: false,
        reason:
          "Only bonds in a ring can be removed; this would split the molecule",
      };
}

/**
 * Removes a ring bond, opening the ring. The reverse of connectAtoms: an end
 * that already carries hydrogens gets one back for the freed slot.
 */
export function removeBond(
  molecule: Molecule,
  bondId: BondId,
): { molecule: Molecule; added: AtomId[] } {
  assertAvailable(checkRemoveBond(molecule, bondId));

  const bond = getBond(molecule, bondId);
  const draft = new Draft(molecule);
  draft.bonds = draft.bonds.filter((b) => b.id !== bondId);
  const added: AtomId[] = [];

  for (const end of [bond.a, bond.b]) {
    if (attachedHydrogens(molecule, end).length > 0) {
      const hydrogen = draft.addAtom("H");
      draft.addBond(end, hydrogen, 1);
      added.push(hydrogen);
    }
  }

  return { molecule: draft.finish(), added };
}

// ---------------------------------------------------------------------------
// Stereochemistry (the shape is stored; see stereo.ts)

/** Sets or clears a stereocentre's handedness */
export function setAtomParity(
  molecule: Molecule,
  atomId: AtomId,
  parity: Parity | null,
): Molecule {
  if (parity && !canHaveParity(molecule, atomId)) {
    throw new EditError(
      `${elementName(molecule, atomId)} here can't be a stereocentre`,
    );
  }
  const draft = new Draft(molecule);
  draft.atoms = draft.atoms.map((atom) =>
    atom.id === atomId ? withParity(atom, parity) : atom,
  );
  return draft.finish();
}

/** Sets or clears a double bond's cis/trans configuration */
export function setBondStereo(
  molecule: Molecule,
  bondId: BondId,
  stereo: BondStereo | null,
): Molecule {
  if (stereo && !canHaveBondStereo(molecule, bondId)) {
    throw new EditError("This bond can't be cis or trans");
  }
  const draft = new Draft(molecule);
  draft.bonds = draft.bonds.map((bond) =>
    bond.id === bondId ? withBondStereo(bond, stereo) : bond,
  );
  return draft.finish();
}

// ---------------------------------------------------------------------------
// Bond order

/** Hydrogens on `atomId` that could be removed to free slots for `bond` */
function removableHydrogens(molecule: Molecule, atomId: AtomId, bond: Bond) {
  const partner = otherAtom(bond, atomId);
  return attachedHydrogens(molecule, atomId)
    .filter((id) => id !== partner)
    .sort((a, b) => b - a); // newest first
}

/**
 * Raising a bond order may remove hydrogens from either end to free slots,
 * like swapping an H for a double bond on a Molymod kit. It's only
 * unavailable if there still wouldn't be room.
 */
export function checkBondOrder(
  molecule: Molecule,
  bondId: BondId,
  order: BondOrder,
): Availability {
  const bond = getBond(molecule, bondId);
  const extra = order - bond.order;

  for (const end of [bond.a, bond.b]) {
    const { name } = ELEMENTS[getAtom(molecule, end).element];
    const valence = valenceOf(molecule, end);

    if (valence < order) {
      const plural = valence === 1 ? "bond" : "bonds";
      return {
        ok: false,
        reason: `${name} can only form ${valence} ${plural}`,
      };
    }

    if (extra > 0) {
      const available =
        freeSlots(molecule, end) +
        removableHydrogens(molecule, end, bond).length;
      if (available < extra) {
        return { ok: false, reason: `${name} doesn't have enough free slots` };
      }
    }
  }

  return OK;
}

export function setBondOrder(
  molecule: Molecule,
  bondId: BondId,
  order: BondOrder,
): { molecule: Molecule; removed: AtomId[] } {
  assertAvailable(checkBondOrder(molecule, bondId, order));

  const bond = getBond(molecule, bondId);
  const extra = order - bond.order;
  const removed: AtomId[] = [];

  if (extra > 0) {
    for (const end of [bond.a, bond.b]) {
      const shortfall = extra - freeSlots(molecule, end);
      if (shortfall > 0) {
        removed.push(
          ...removableHydrogens(molecule, end, bond).slice(0, shortfall),
        );
      }
    }
  }

  const draft = new Draft(molecule);
  draft.removeAtoms(new Set(removed));
  draft.bonds = draft.bonds.map((b) => (b.id === bondId ? { ...b, order } : b));

  return { molecule: draft.finish(), removed };
}

// ---------------------------------------------------------------------------
// Hydrogens

/** Bonds a hydrogen to every empty slot (hydrogen atoms themselves are skipped) */
export function fillHydrogens(molecule: Molecule): {
  molecule: Molecule;
  added: AtomId[];
} {
  const draft = new Draft(molecule);
  const added: AtomId[] = [];

  for (const atom of molecule.atoms) {
    if (atom.element === "H") {
      continue;
    }
    for (let i = freeSlots(molecule, atom.id); i > 0; i--) {
      const hydrogen = draft.addAtom("H");
      draft.addBond(atom.id, hydrogen, 1);
      added.push(hydrogen);
    }
  }

  return { molecule: added.length > 0 ? draft.finish() : molecule, added };
}
