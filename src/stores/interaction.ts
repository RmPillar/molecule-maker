import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";
import type { ElementSymbol } from "../core/elements";
import { checkAttach, checkRemoveBond, connectableAtoms } from "../core/edits";
import { removalFragments } from "../core/fragments";
import type { AtomId, BondId, BondOrder, Molecule } from "../core/molecule";
import type { RingKind } from "../core/rings";
import type {
  AttachPreview,
  FragmentPreview,
  PickTarget,
} from "../core/selection";
import { renumber } from "../core/serialise";
import { useMoleculeStore } from "./molecule";
import { useSessionStore } from "./session";
import { useStereoStore, type BondLabel, type CentreLabel } from "./stereo";
import { useToastStore } from "./toast";

export type Interaction =
  | { readonly kind: "idle" }
  | {
      readonly kind: "atom";
      readonly atomId: AtomId;
      readonly x: number;
      readonly y: number;
      readonly panel: AtomPanel;
    }
  | {
      readonly kind: "bond";
      readonly bondId: BondId;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "choose";
      readonly atomId: AtomId;
      readonly fragments: AtomId[][];
      readonly active: number | null;
    }
  | {
      readonly kind: "attach";
      /** Atom on the current molecule the new one bonds to */
      readonly atomId: AtomId;
      /** The molecule being attached, with ids past the current ones */
      readonly incoming: Molecule;
      /** Its atoms that can take the bond */
      readonly eligible: AtomId[];
    }
  | {
      readonly kind: "connect";
      /** Atom the new bond starts from */
      readonly atomId: AtomId;
      /** Atoms it can bond to */
      readonly eligible: AtomId[];
    };

/** Which page of an atom's menu is showing */
export type AtomPanel = "actions" | "add" | "replace";

const IDLE: Interaction = { kind: "idle" };

/**
 * What the user is doing: browsing, in an atom or bond menu, choosing which
 * piece of the molecule to keep, or where to attach another molecule. Edits
 * go through the molecule store.
 */
export const useInteractionStore = defineStore("interaction", () => {
  const molecule = useMoleculeStore();
  const toast = useToastStore();
  // Shallow: every change replaces the whole state, and the molecule being
  // attached must stay a plain object to be posted to the chemistry worker
  const state = shallowRef<Interaction>(IDLE);

  /** The atom or bond whose menu is open */
  const selected = computed<PickTarget | null>(() => {
    const current = state.value;
    if (
      current.kind === "atom" ||
      current.kind === "attach" ||
      current.kind === "connect"
    ) {
      return { kind: "atom", id: current.atomId };
    }
    if (current.kind === "bond") {
      return { kind: "bond", id: current.bondId };
    }
    return null;
  });

  const fragmentPreview = computed<FragmentPreview | null>(() => {
    const current = state.value;
    if (current.kind !== "choose") {
      return null;
    }
    const { orphanedHydrogens } = removalFragments(
      molecule.molecule,
      current.atomId,
    );
    return {
      fragments: current.fragments,
      active: current.active,
      removing: [current.atomId, ...orphanedHydrogens],
    };
  });

  const attachPreview = computed<AttachPreview | null>(() => {
    const current = state.value;
    if (current.kind === "attach") {
      return {
        anchor: current.atomId,
        incoming: current.incoming.atoms.map((atom) => atom.id),
        eligible: current.eligible,
      };
    }
    if (current.kind === "connect") {
      return {
        anchor: current.atomId,
        incoming: [],
        eligible: current.eligible,
      };
    }
    return null;
  });

  /** The molecule shown beside the current one while attaching */
  const incoming = computed(() =>
    state.value.kind === "attach" ? state.value.incoming : null,
  );

  function close() {
    state.value = IDLE;
  }

  function fragmentIndex(target: PickTarget | null): number | null {
    const current = state.value;
    if (current.kind !== "choose" || !target) {
      return null;
    }
    const atoms =
      target.kind === "atom"
        ? [target.id]
        : (() => {
            const bond = molecule.molecule.bonds.find(
              (b) => b.id === target.id,
            );
            return bond ? [bond.a, bond.b] : [];
          })();
    const index = current.fragments.findIndex((fragment) =>
      atoms.every((id) => fragment.includes(id)),
    );
    return index === -1 ? null : index;
  }

  /** A click in the 3D view (`target` null for empty space) */
  function select(target: PickTarget | null, x: number, y: number) {
    const current = state.value;
    if (current.kind === "attach") {
      if (target?.kind === "atom" && current.eligible.includes(target.id)) {
        finishAttach(target.id);
      }
      return;
    }
    if (current.kind === "connect") {
      if (target?.kind === "atom" && current.eligible.includes(target.id)) {
        molecule.connect(current.atomId, target.id);
        close();
      }
      return;
    }
    if (state.value.kind === "choose") {
      const index = fragmentIndex(target);
      if (index !== null) {
        keep(index);
      }
      return;
    }

    if (target?.kind === "atom") {
      state.value = { kind: "atom", atomId: target.id, x, y, panel: "actions" };
    } else if (target?.kind === "bond") {
      state.value = { kind: "bond", bondId: target.id, x, y };
    } else {
      close();
    }
  }

  function hover(target: PickTarget | null) {
    const current = state.value;
    if (current.kind === "choose") {
      state.value = { ...current, active: fragmentIndex(target) };
    }
  }

  function showAddPanel() {
    if (state.value.kind === "atom") {
      state.value = { ...state.value, panel: "add" };
    }
  }

  function showReplacePanel() {
    if (state.value.kind === "atom") {
      state.value = { ...state.value, panel: "replace" };
    }
  }

  function showActions() {
    if (state.value.kind === "atom") {
      state.value = { ...state.value, panel: "actions" };
    }
  }

  function addAtom(element: ElementSymbol) {
    if (state.value.kind === "atom") {
      molecule.addAtom(state.value.atomId, element);
      close();
    }
  }

  function addRing(kind: RingKind) {
    if (state.value.kind === "atom") {
      molecule.addRing(state.value.atomId, kind);
      close();
    }
  }

  function replaceAtom(element: ElementSymbol) {
    if (state.value.kind === "atom") {
      molecule.replaceAtom(state.value.atomId, element);
      close();
    }
  }

  /** Removes the atom whose menu is open, or asks which side to keep */
  function removeAtom() {
    if (state.value.kind !== "atom") {
      return;
    }
    const { atomId } = state.value;
    const plan = molecule.planRemoval(atomId);

    if (plan.kind === "direct") {
      molecule.removeAtom(atomId);
      close();
    } else {
      state.value = {
        kind: "choose",
        atomId,
        fragments: plan.fragments,
        active: null,
      };
    }
  }

  function keep(index: number) {
    const current = state.value;
    const keepAtom =
      current.kind === "choose" ? current.fragments[index]?.[0] : undefined;
    if (current.kind === "choose" && keepAtom !== undefined) {
      molecule.removeAtom(current.atomId, keepAtom);
      close();
    }
  }

  /**
   * Starts attaching `picked` to `atomId`: it's shown beside the molecule and
   * the user clicks which of its atoms bonds on. With only one possible atom
   * it's attached straight away.
   */
  function startAttach(atomId: AtomId, picked: Molecule) {
    const renumbered = renumber(picked, molecule.molecule.nextId);
    const eligible = renumbered.atoms
      .map((atom) => atom.id)
      .filter((id) => checkAttach(renumbered, id).ok);

    if (eligible.length === 0) {
      close();
      toast.show("Nothing on that molecule has room for another bond", "error");
    } else if (eligible.length === 1) {
      state.value = { kind: "attach", atomId, incoming: renumbered, eligible };
      finishAttach(eligible[0]!);
    } else {
      state.value = { kind: "attach", atomId, incoming: renumbered, eligible };
    }
  }

  function finishAttach(targetId: AtomId) {
    const current = state.value;
    if (current.kind === "attach") {
      molecule.attach(current.atomId, current.incoming, targetId);
      close();
    }
  }

  /** From an atom's menu: the next atom clicked gets bonded to it */
  function startConnect() {
    const current = state.value;
    if (current.kind !== "atom") {
      return;
    }
    const eligible = connectableAtoms(molecule.molecule, current.atomId);
    if (eligible.length > 0) {
      state.value = { kind: "connect", atomId: current.atomId, eligible };
    }
  }

  /** From an atom's menu: sets its charge (the menu stays open) */
  function setCharge(charge: number) {
    const current = state.value;
    if (current.kind === "atom") {
      molecule.setCharge(current.atomId, charge);
    }
  }

  /** From an atom's menu: makes its stereocentre R, S or unspecified */
  function setCentreStereo(label: CentreLabel | null) {
    if (state.value.kind === "atom") {
      useStereoStore().setCentre(state.value.atomId, label);
      close();
    }
  }

  /** From a bond's menu: makes its double bond E, Z or unspecified */
  function setBondStereoLabel(label: BondLabel | null) {
    if (state.value.kind === "bond") {
      useStereoStore().setBond(state.value.bondId, label);
      close();
    }
  }

  function setBondOrder(order: BondOrder) {
    if (state.value.kind !== "bond") {
      return;
    }
    const { bondId } = state.value;
    const bond = molecule.molecule.bonds.find((b) => b.id === bondId);
    if (bond && bond.order !== order) {
      molecule.setBondOrder(bondId, order);
    }
    close();
  }

  /** From a bond's menu: removes the bond, opening its ring */
  function removeBond() {
    if (state.value.kind !== "bond") {
      return;
    }
    const { bondId } = state.value;
    const availability = checkRemoveBond(molecule.molecule, bondId);
    if (availability.ok) {
      molecule.removeBond(bondId);
      close();
    } else {
      toast.show(availability.reason, "error");
    }
  }

  /** Closes atom/bond menus (e.g. when the user starts orbiting) */
  function dismissMenus() {
    if (state.value.kind === "atom" || state.value.kind === "bond") {
      close();
    }
  }

  // Anything that changes the molecule from outside a menu closes it, since
  // the ids it refers to may no longer exist

  function start(element: ElementSymbol) {
    close();
    molecule.start(element);
    useSessionStore().track({ kind: "new" });
  }

  function fillHydrogens() {
    close();
    molecule.fillHydrogens();
  }

  function undo() {
    close();
    molecule.undo();
  }

  function redo() {
    close();
    molecule.redo();
  }

  return {
    state,
    selected,
    fragmentPreview,
    attachPreview,
    incoming,
    select,
    hover,
    showAddPanel,
    showReplacePanel,
    showActions,
    addAtom,
    addRing,
    replaceAtom,
    removeAtom,
    keep,
    startAttach,
    startConnect,
    setCharge,
    setCentreStereo,
    setBondStereoLabel,
    setBondOrder,
    removeBond,
    cancel: close,
    dismissMenus,
    start,
    fillHydrogens,
    undo,
    redo,
  };
});
