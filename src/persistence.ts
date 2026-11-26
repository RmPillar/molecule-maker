import type { Molecule } from "./core/molecule";
import { parseMoleculeFile, serialise } from "./core/serialise";
import {
  DISPLAY_MODES,
  MEASURE_MODES,
  type DisplayMode,
  type MeasureMode,
  type Theme,
} from "./stores/display";
import { safeLocalStorage } from "./storage";

// The current molecule and display preferences survive a page refresh.
// Storage can be missing or full, so every access is best-effort.

const AUTOSAVE_KEY = "molecule-maker:autosave";
const PREFS_KEY = "molecule-maker:prefs";
const SAVED_KEY = "molecule-maker:saved";
const SESSION_KEY = "molecule-maker:session";

export interface Prefs {
  displayMode?: DisplayMode;
  infoOpen?: boolean;
  theme?: Theme;
  measure?: MeasureMode;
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
    if (DISPLAY_MODES.includes(stored.displayMode!)) {
      prefs.displayMode = stored.displayMode;
    }
    if (typeof stored.infoOpen === "boolean") {
      prefs.infoOpen = stored.infoOpen;
    }
    if (
      stored.theme === "light" ||
      stored.theme === "dark" ||
      stored.theme === "auto"
    ) {
      prefs.theme = stored.theme;
    }
    if (MEASURE_MODES.includes(stored.measure!)) {
      prefs.measure = stored.measure;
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

/** A molecule in the user's "My molecules" list */
export interface SavedMolecule {
  readonly id: string;
  /** The user's name for it (IUPAC name or formula unless they changed it) */
  readonly name: string;
  /** The user's notes; empty if none */
  readonly description: string;
  readonly formula: string;
  /** Milliseconds since the epoch */
  readonly savedAt: number;
  readonly molecule: Molecule;
}

interface StoredMolecule {
  id: string;
  name: string;
  /** Missing on entries saved before descriptions existed */
  description?: string;
  formula: string;
  savedAt: number;
  /** In the same format as a saved file, so it's validated the same way */
  file: string;
}

export function readSaved(storage = safeLocalStorage()): SavedMolecule[] {
  try {
    const stored: unknown = JSON.parse(storage?.getItem(SAVED_KEY) ?? "[]");
    if (!Array.isArray(stored)) {
      return [];
    }
    return stored.flatMap((entry: Partial<StoredMolecule>) => {
      if (
        typeof entry?.id !== "string" ||
        typeof entry.name !== "string" ||
        typeof entry.formula !== "string" ||
        typeof entry.savedAt !== "number" ||
        typeof entry.file !== "string"
      ) {
        return [];
      }
      const parsed = parseMoleculeFile(entry.file);
      return parsed.ok
        ? [
            {
              id: entry.id,
              name: entry.name,
              description:
                typeof entry.description === "string" ? entry.description : "",
              formula: entry.formula,
              savedAt: entry.savedAt,
              molecule: parsed.molecule,
            },
          ]
        : [];
    });
  } catch {
    return [];
  }
}

/** Returns false if the list couldn't be stored (e.g. storage is full) */
export function writeSaved(
  saved: readonly SavedMolecule[],
  storage = safeLocalStorage(),
): boolean {
  try {
    if (!storage) {
      return false;
    }
    const stored: StoredMolecule[] = saved.map(
      ({ id, name, description, formula, savedAt, molecule }) => ({
        id,
        name,
        description,
        formula,
        savedAt,
        file: serialise(molecule, { name, now: new Date(savedAt) }),
      }),
    );
    storage.setItem(SAVED_KEY, JSON.stringify(stored));
    return true;
  } catch {
    return false;
  }
}

/** Where the open molecule came from, so "New" can offer the right save */
export type Origin =
  | { readonly kind: "new" }
  | { readonly kind: "starter"; readonly title: string }
  | { readonly kind: "file"; readonly name: string }
  | { readonly kind: "saved"; readonly id: string };

export interface Session {
  readonly origin: Origin;
  /** structureKey of the molecule as it was opened or last saved */
  readonly baseline: string;
}

function isOrigin(value: unknown): value is Origin {
  const origin = value as Partial<Record<string, unknown>> | null;
  switch (origin?.kind) {
    case "new":
      return true;
    case "starter":
      return typeof origin.title === "string";
    case "file":
      return typeof origin.name === "string";
    case "saved":
      return typeof origin.id === "string";
    default:
      return false;
  }
}

export function readSession(storage = safeLocalStorage()): Session | null {
  try {
    const stored = JSON.parse(storage?.getItem(SESSION_KEY) ?? "null") as {
      origin?: unknown;
      baseline?: unknown;
    } | null;
    return stored &&
      isOrigin(stored.origin) &&
      typeof stored.baseline === "string"
      ? { origin: stored.origin, baseline: stored.baseline }
      : null;
  } catch {
    return null;
  }
}

export function writeSession(session: Session, storage = safeLocalStorage()) {
  try {
    storage?.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Best-effort
  }
}
