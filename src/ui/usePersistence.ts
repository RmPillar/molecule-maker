import { watch } from "vue";
import {
  readAutosave,
  readPrefs,
  writeAutosave,
  writePrefs,
} from "../persistence";
import { useDisplayStore } from "../stores/display";
import { useMoleculeStore } from "../stores/molecule";
import { useSessionStore } from "../stores/session";

const AUTOSAVE_DELAY_MS = 300;

/**
 * Restores display preferences and, unless `molecule` is false, the last
 * molecule. Returns whether a molecule was restored.
 */
export function restoreSession({ molecule = true } = {}): boolean {
  const display = useDisplayStore();
  const { displayMode, infoOpen, theme, measure } = readPrefs();
  if (displayMode) {
    display.setMode(displayMode);
  }
  if (infoOpen !== undefined) {
    display.setInfoOpen(infoOpen);
  }
  if (theme) {
    display.setTheme(theme);
  }
  if (measure) {
    display.setMeasure(measure);
  }

  const saved = molecule ? readAutosave() : null;
  if (saved) {
    useMoleculeStore().reset(saved);
    // Where it came from, so New still offers the right way to save it
    useSessionStore().restore();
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
    () =>
      [display.mode, display.infoOpen, display.theme, display.measure] as const,
    ([displayMode, infoOpen, theme, measure]) =>
      writePrefs({ displayMode, infoOpen, theme, measure }),
  );
}
