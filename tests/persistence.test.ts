import { describe, expect, it } from "vitest";
import {
  readAutosave,
  readPrefs,
  readSaved,
  writeAutosave,
  writePrefs,
  writeSaved,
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
    writePrefs({ displayMode: "stick" }, storage);
    expect(readPrefs(storage)).toEqual({ displayMode: "stick" });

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

describe("My molecules storage", () => {
  it("round-trips the saved list", () => {
    const storage = memoryStorage();
    const saved = [
      {
        id: "a",
        name: "ethanoic acid",
        description: "Vinegar's acid",
        formula: "C2H4O2",
        savedAt: 1_700_000_000_000,
        molecule: DEMOS.ethanoicAcid!(),
      },
    ];

    expect(writeSaved(saved, storage)).toBe(true);
    expect(readSaved(storage)).toEqual(saved);
  });

  it("skips damaged entries and survives junk", () => {
    const storage = memoryStorage();
    writeSaved(
      [
        {
          id: "a",
          name: "hexane",
          description: "",
          formula: "C6H14",
          savedAt: 1,
          molecule: DEMOS.hexane!(),
        },
      ],
      storage,
    );
    const stored = JSON.parse(storage.getItem("molecule-maker:saved")!);
    stored.push({
      id: "b",
      name: "broken",
      formula: "X",
      savedAt: 2,
      file: "{",
    });
    stored.push("nonsense");
    storage.setItem("molecule-maker:saved", JSON.stringify(stored));

    expect(readSaved(storage).map((entry) => entry.id)).toEqual(["a"]);

    storage.setItem("molecule-maker:saved", "not json");
    expect(readSaved(storage)).toEqual([]);
  });
});

describe("My molecules from before descriptions", () => {
  it("reads them with an empty description", () => {
    const storage = memoryStorage();
    writeSaved(
      [
        {
          id: "a",
          name: "hexane",
          description: "gone",
          formula: "C6H14",
          savedAt: 1,
          molecule: DEMOS.hexane!(),
        },
      ],
      storage,
    );
    const stored = JSON.parse(storage.getItem("molecule-maker:saved")!);
    delete stored[0].description;
    storage.setItem("molecule-maker:saved", JSON.stringify(stored));

    expect(readSaved(storage)[0]!.description).toBe("");
  });
});

describe("theme preference", () => {
  it("keeps a valid theme and drops anything else", () => {
    const storage = memoryStorage();
    writePrefs({ theme: "dark" }, storage);
    expect(readPrefs(storage).theme).toBe("dark");

    storage.setItem("molecule-maker:prefs", JSON.stringify({ theme: "blue" }));
    expect(readPrefs(storage).theme).toBeUndefined();
  });
});

describe("bond length preference", () => {
  it("keeps a valid setting and drops anything else", () => {
    const storage = memoryStorage();
    writePrefs({ measure: "hover" }, storage);
    expect(readPrefs(storage).measure).toBe("hover");

    storage.setItem("molecule-maker:prefs", JSON.stringify({ measure: "on" }));
    expect(readPrefs(storage).measure).toBeUndefined();
  });
});
