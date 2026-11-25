import type { Molecule } from "./core/molecule";
import { parseMoleculeFile, serialise } from "./core/serialise";
import type { DisplayMode } from "./stores/display";
import { safeLocalStorage } from "./storage";

// The current molecule and display preferences survive a page refresh.
// Storage can be missing or full, so every access is best-effort.

const AUTOSAVE_KEY = "molecule-maker:autosave";
const PREFS_KEY = "molecule-maker:prefs";

export interface Prefs {
  displayMode?: DisplayMode;
  infoOpen?: boolean;
}

export function readAutosave(storage = safeLocalStorage()): Molecule | null {
  try {
    const raw = storage?.getItem(AUTOSAVE_KEY);
    if (!raw) {
      return null;
    }
    const result = parseMoleculeFile(raw);
    return result.ok ? result.molecule : null;
  } catch {
    return null;
  }
}

export function writeAutosave(
  molecule: Molecule,
  storage = safeLocalStorage(),
) {
  try {
    if (molecule.atoms.length === 0) {
      storage?.removeItem(AUTOSAVE_KEY);
    } else {
      storage?.setItem(AUTOSAVE_KEY, serialise(molecule));
    }
  } catch {
    // Best-effort
  }
}

export function readPrefs(storage = safeLocalStorage()): Prefs {
  try {
    const stored = JSON.parse(storage?.getItem(PREFS_KEY) ?? "{}") as Prefs;
    const prefs: Prefs = {};
    if (stored.displayMode === "simple" || stored.displayMode === "realistic") {
      prefs.displayMode = stored.displayMode;
    }
    if (typeof stored.infoOpen === "boolean") {
      prefs.infoOpen = stored.infoOpen;
    }
    return prefs;
  } catch {
    return {};
  }
}

export function writePrefs(prefs: Prefs, storage = safeLocalStorage()) {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Best-effort
  }
}
