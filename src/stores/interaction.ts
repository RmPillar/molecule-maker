import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { ElementSymbol } from "../core/elements";
import { removalFragments } from "../core/fragments";
import type { AtomId, BondId, BondOrder } from "../core/molecule";
import type { RingKind } from "../core/rings";
import type { FragmentPreview, PickTarget } from "../core/selection";
import { useMoleculeStore } from "./molecule";

export type Interaction =
  | { readonly kind: "idle" }
  | {
      readonly kind: "atom";
      readonly atomId: AtomId;
      readonly x: number;
      readonly y: number;
      readonly panel: "actions" | "add";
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
    };

const IDLE: Interaction = { kind: "idle" };

/**
 * What the user is doing: browsing, in an atom or bond menu, or choosing
 * which piece of the molecule to keep. Edits go through the molecule store.
 */
export const useInteractionStore = defineStore("interaction", () => {
  const molecule = useMoleculeStore();
  const state = ref<Interaction>(IDLE);

  /** The atom or bond whose menu is open */
  const selected = computed<PickTarget | null>(() => {
    const current = state.value;
    if (current.kind === "atom") {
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
    select,
    hover,
    showAddPanel,
    showActions,
    addAtom,
    addRing,
    removeAtom,
    keep,
    setBondOrder,
    cancel: close,
    dismissMenus,
    start,
    fillHydrogens,
    undo,
    redo,
  };
});
