import { watch } from "vue";
import {
  readAutosave,
  readPrefs,
  writeAutosave,
  writePrefs,
} from "../persistence";
import { useDisplayStore } from "../stores/display";
import { useMoleculeStore } from "../stores/molecule";

const AUTOSAVE_DELAY_MS = 300;

/** Restores the last session; returns false if there was nothing to restore */
export function restoreSession(): boolean {
  const display = useDisplayStore();
  const { displayMode } = readPrefs();
  if (displayMode) {
    display.setMode(displayMode);
  }

  const saved = readAutosave();
  if (saved) {
    useMoleculeStore().reset(saved);
  }
  return saved !== null;
}

/** Keeps the autosave and preferences up to date */
export function usePersistence() {
  const molecule = useMoleculeStore();
  const display = useDisplayStore();
  let timer: ReturnType<typeof setTimeout> | undefined;

  watch(
    () => molecule.molecule,
    (current) => {
      clearTimeout(timer);
      timer = setTimeout(() => writeAutosave(current), AUTOSAVE_DELAY_MS);
    },
  );
  watch(
    () => display.mode,
    (displayMode) => writePrefs({ displayMode }),
  );
}
