import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";
import * as edits from "../core/edits";
import type { ElementSymbol } from "../core/elements";
import * as history from "../core/history";
import {
  createMolecule,
  EMPTY_MOLECULE,
  type AtomId,
  type BondId,
  type BondOrder,
  type BondStereo,
  type Molecule,
  type Parity,
} from "../core/molecule";
import type { RingKind } from "../core/rings";
import { renumber } from "../core/serialise";

/**
 * Owns the molecule and its undo history. Every edit goes through here so it
 * is recorded as one undo step.
 */
export const useMoleculeStore = defineStore("molecule", () => {
  // Snapshots are immutable, so a shallow ref avoids deep-proxying history
  const state = shallowRef(history.createHistory<Molecule>(EMPTY_MOLECULE));

  const molecule = computed(() => state.value.present);
  const isEmpty = computed(() => molecule.value.atoms.length === 0);
  const canUndo = computed(() => history.canUndo(state.value));
  const canRedo = computed(() => history.canRedo(state.value));

  function commit(next: Molecule) {
    state.value = history.record(state.value, next);
  }

  function start(element: ElementSymbol) {
    commit(createMolecule(element));
  }

  /** Replaces the molecule and starts a fresh history (e.g. on app start) */
  function reset(next: Molecule) {
    state.value = history.createHistory(next);
  }

  /**
   * Replaces the molecule as one undo step. Ids are renumbered past the
   * current ones so the view treats it as entirely new.
   */
  function load(next: Molecule) {
    commit(renumber(next, molecule.value.nextId));
  }

  function clear() {
    commit(EMPTY_MOLECULE);
  }

  function addAtom(parentId: AtomId, element: ElementSymbol): AtomId {
    const result = edits.addAtom(molecule.value, parentId, element);
    commit(result.molecule);
    return result.atomId;
  }

  function addRing(parentId: AtomId, kind: RingKind): AtomId[] {
    const result = edits.addRing(molecule.value, parentId, kind);
    commit(result.molecule);
    return result.atomIds;
  }

  function replaceAtom(atomId: AtomId, element: ElementSymbol): AtomId[] {
    const result = edits.replaceAtom(molecule.value, atomId, element);
    commit(result.molecule);
    return result.removed;
  }

  /** Bonds another molecule (ids already past ours) onto `anchorId` */
  function attach(
    anchorId: AtomId,
    incoming: Molecule,
    targetId: AtomId,
  ): AtomId[] {
    const result = edits.attachMolecule(
      molecule.value,
      anchorId,
      incoming,
      targetId,
    );
    commit(result.molecule);
    return result.removed;
  }

  /** Bonds two atoms already in the molecule, e.g. to close a ring */
  function connect(a: AtomId, b: AtomId): AtomId[] {
    const result = edits.connectAtoms(molecule.value, a, b);
    commit(result.molecule);
    return result.removed;
  }

  /** Sets an atom's charge; hydrogens that no longer fit are removed */
  function setCharge(atomId: AtomId, charge: number): AtomId[] {
    const result = edits.setCharge(molecule.value, atomId, charge);
    commit(result.molecule);
    return result.removed;
  }

  /** Adds an atom or ion as a separate piece (e.g. Na⁺ to make a salt) */
  function addSeparateAtom(element: ElementSymbol, charge?: number): AtomId {
    const result = edits.addSeparateAtom(molecule.value, element, charge);
    commit(result.molecule);
    return result.atomId;
  }

  /** Sets or clears a stereocentre's stored handedness */
  function setAtomParity(atomId: AtomId, parity: Parity | null) {
    commit(edits.setAtomParity(molecule.value, atomId, parity));
  }

  /** Sets or clears a double bond's stored cis/trans */
  function setBondStereo(bondId: BondId, stereo: BondStereo | null) {
    commit(edits.setBondStereo(molecule.value, bondId, stereo));
  }

  function planRemoval(atomId: AtomId): edits.RemovalPlan {
    return edits.planRemoval(molecule.value, atomId);
  }

  function removeAtom(atomId: AtomId, keepAtomId?: AtomId): AtomId[] {
    const result = edits.removeAtom(molecule.value, atomId, keepAtomId);
    commit(result.molecule);
    return result.removed;
  }

  function setBondOrder(bondId: BondId, order: BondOrder): AtomId[] {
    const result = edits.setBondOrder(molecule.value, bondId, order);
    commit(result.molecule);
    return result.removed;
  }

  /** Removes a ring bond, opening the ring */
  function removeBond(bondId: BondId): AtomId[] {
    const result = edits.removeBond(molecule.value, bondId);
    commit(result.molecule);
    return result.added;
  }

  function fillHydrogens(): AtomId[] {
    const result = edits.fillHydrogens(molecule.value);
    commit(result.molecule);
    return result.added;
  }

  function undo() {
    state.value = history.undo(state.value);
  }

  function redo() {
    state.value = history.redo(state.value);
  }

  return {
    molecule,
    isEmpty,
    canUndo,
    canRedo,
    start,
    reset,
    load,
    clear,
    addAtom,
    addRing,
    replaceAtom,
    attach,
    connect,
    setCharge,
    addSeparateAtom,
    setAtomParity,
    setBondStereo,
    planRemoval,
    removeAtom,
    setBondOrder,
    removeBond,
    fillHydrogens,
    undo,
    redo,
  };
});
