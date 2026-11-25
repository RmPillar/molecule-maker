import { describe, expect, it } from "vitest";
import {
  readAutosave,
  readPrefs,
  writeAutosave,
  writePrefs,
} from "../src/persistence";
import { EMPTY_MOLECULE } from "../src/core/molecule";
import { DEMOS } from "../src/dev/demos";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

describe("autosave", () => {
  it("restores what was saved", () => {
    const storage = memoryStorage();
    const molecule = DEMOS.ethanoicAcid!();

    writeAutosave(molecule, storage);

    expect(readAutosave(storage)).toEqual(molecule);
  });

  it("clears the autosave for an empty molecule", () => {
    const storage = memoryStorage();
    writeAutosave(DEMOS.hexane!(), storage);
    writeAutosave(EMPTY_MOLECULE, storage);

    expect(readAutosave(storage)).toBeNull();
    expect(storage.length).toBe(0);
  });

  it("ignores corrupt data and missing storage", () => {
    const storage = memoryStorage();
    storage.setItem("molecule-maker:autosave", "{broken");

    expect(readAutosave(storage)).toBeNull();
    expect(readAutosave(null)).toBeNull();
    expect(() => writeAutosave(DEMOS.hexane!(), null)).not.toThrow();
  });

  it("survives storage that throws", () => {
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    } as unknown as Storage;

    expect(readAutosave(throwing)).toBeNull();
    expect(() => writeAutosave(DEMOS.hexane!(), throwing)).not.toThrow();
  });
});

describe("prefs", () => {
  it("remembers the display mode and ignores junk", () => {
    const storage = memoryStorage();
    expect(readPrefs(storage)).toEqual({});

    writePrefs({ displayMode: "realistic" }, storage);
    expect(readPrefs(storage)).toEqual({ displayMode: "realistic" });

    storage.setItem(
      "molecule-maker:prefs",
      JSON.stringify({ displayMode: "sideways" }),
    );
    expect(readPrefs(storage)).toEqual({});
  });

  it("remembers whether the info panel is open", () => {
    const storage = memoryStorage();

    writePrefs({ displayMode: "simple", infoOpen: false }, storage);
    expect(readPrefs(storage)).toEqual({
      displayMode: "simple",
      infoOpen: false,
    });

    storage.setItem(
      "molecule-maker:prefs",
      JSON.stringify({ infoOpen: "nope" }),
    );
    expect(readPrefs(storage)).toEqual({});
  });
});
