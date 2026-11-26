import { defineStore } from "pinia";
import { computed, shallowRef, watch } from "vue";
import { EMPTY_MOLECULE } from "../core/molecule";
import { structureKey } from "../core/serialise";
import { readSession, writeSession, type Origin } from "../persistence";
import { useMoleculeStore } from "./molecule";
import { useSavedStore } from "./saved";

/**
 * Where the open molecule came from and whether it has changed since it was
 * opened or last saved, so starting a new one can offer to save it.
 */
export const useSessionStore = defineStore("session", () => {
  const molecule = useMoleculeStore();
  const saved = useSavedStore();

  const origin = shallowRef<Origin>({ kind: "new" });
  const baseline = shallowRef(structureKey(EMPTY_MOLECULE));
  /** Whether the "save before starting again?" dialog is open */
  const asking = shallowRef(false);

  /** The My molecules entry it was opened from, if that still exists */
  const savedEntry = computed(() => {
    const current = origin.value;
    return current.kind === "saved"
      ? (saved.molecules.find((entry) => entry.id === current.id) ?? null)
      : null;
  });

  /** Changed since it was opened or saved (ids and hydrogens' order aside) */
  const isDirty = computed(
    () =>
      !molecule.isEmpty && structureKey(molecule.molecule) !== baseline.value,
  );

  /** Records that the open molecule, as it is now, came from `from` */
  function track(from: Origin) {
    origin.value = from;
    baseline.value = structureKey(molecule.molecule);
  }

  /** Restores what was being tracked before a page reload */
  function restore() {
    const stored = readSession();
    if (stored) {
      origin.value = stored.origin;
      baseline.value = stored.baseline;
    }
  }

  // Written straight away, so a reload right after opening still knows
  watch(
    [origin, baseline],
    ([from, key]) => writeSession({ origin: from, baseline: key }),
    { flush: "sync" },
  );

  return {
    origin,
    baseline,
    asking,
    savedEntry,
    isDirty,
    track,
    restore,
  };
});
