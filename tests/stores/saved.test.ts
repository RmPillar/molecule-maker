import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { renumber } from "../../src/core/serialise";
import { readSaved } from "../../src/persistence";
import { MAX_SAVED, useSavedStore } from "../../src/stores/saved";
import { Builder } from "../core/helpers";

describe("saved store", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it("adds to the top, named by the formula when there's no name", () => {
    const saved = useSavedStore();
    saved.save(createMolecule("C"), { name: "methane", description: "" });
    saved.save(createMolecule("O"));

    expect(saved.molecules.map((entry) => entry.name)).toEqual([
      "H2O",
      "methane",
    ]);
    expect(saved.molecules[1]!.formula).toBe("CH4");
    // Written through to storage
    expect(readSaved().map((entry) => entry.name)).toEqual(["H2O", "methane"]);
  });

  it("moves the same structure to the top instead of adding it twice", () => {
    const saved = useSavedStore();
    const ethanol = new Builder("C");
    ethanol.add(ethanol.add(1), "O");
    saved.save(ethanol.molecule, { name: "ethanol", description: "" });
    saved.save(createMolecule("N"));
    saved.save(renumber(ethanol.molecule, 50), {
      name: "my ethanol",
      description: "",
    });

    expect(saved.molecules.map((entry) => entry.name)).toEqual([
      "my ethanol",
      "H3N",
    ]);
  });

  it("removes an entry, and keeps at most MAX_SAVED", () => {
    const saved = useSavedStore();
    // Chains of different lengths, so none are duplicates
    for (let length = 0; length <= MAX_SAVED; length++) {
      const chain = new Builder("C");
      chain.chain(1, length);
      saved.save(chain.molecule);
    }
    expect(saved.molecules).toHaveLength(MAX_SAVED);

    saved.remove(saved.molecules[0]!.id);
    expect(saved.molecules).toHaveLength(MAX_SAVED - 1);
  });

  it("keeps a description, trimmed, and an entry's id when saved again", () => {
    const saved = useSavedStore();
    saved.save(createMolecule("C"), {
      name: "  gas  ",
      description: "  From the hob  ",
    });
    const id = saved.molecules[0]!.id;
    saved.save(createMolecule("C"), { name: "methane", description: "" });

    expect(saved.molecules).toHaveLength(1);
    expect(saved.molecules[0]).toMatchObject({ id, name: "methane" });
    expect(readSaved()[0]!.description).toBe("");

    saved.save(createMolecule("C"), { name: "gas", description: " hob " });
    expect(saved.molecules[0]).toMatchObject({
      name: "gas",
      description: "hob",
    });
  });

  it("opens the save dialog with a suggestion, or the saved details", () => {
    const saved = useSavedStore();
    saved.startSaving(createMolecule("C"), "methane");
    expect(saved.editor).toMatchObject({
      kind: "new",
      existingId: null,
      details: { name: "methane", description: "" },
    });

    expect(saved.submit({ name: "Marsh gas", description: "Bubbles" }).ok).toBe(
      true,
    );
    expect(saved.editor).toBeNull();
    const id = saved.molecules[0]!.id;

    // Saving it again starts from what's saved, and updates it
    saved.startSaving(createMolecule("C"), "methane");
    expect(saved.editor).toMatchObject({
      existingId: id,
      details: { name: "Marsh gas", description: "Bubbles" },
    });
    saved.cancelEditing();
    expect(saved.editor).toBeNull();
    expect(saved.molecules).toHaveLength(1);
  });

  it("edits a saved molecule's name and description", () => {
    const saved = useSavedStore();
    saved.save(createMolecule("O"), { name: "water", description: "" });
    const id = saved.molecules[0]!.id;

    saved.startEditing(id);
    expect(saved.editor).toMatchObject({
      kind: "edit",
      details: { name: "water", description: "" },
    });
    saved.submit({ name: "Ice, melted", description: "H₂O" });

    expect(saved.molecules[0]).toMatchObject({
      id,
      name: "Ice, melted",
      description: "H₂O",
    });
    // An empty name falls back to the formula
    saved.update(id, { name: " ", description: "" });
    expect(saved.molecules[0]!.name).toBe("H2O");
  });

  it("overwrites a saved molecule's structure, keeping its details", () => {
    const saved = useSavedStore();
    const id = saved.save(createMolecule("C"), {
      name: "My gas",
      description: "Mine",
    })!;
    saved.save(createMolecule("O"));
    const ethane = new Builder("C");
    ethane.add(1);

    expect(saved.overwrite(id, ethane.molecule)).toBe(true);
    expect(saved.molecules[0]).toMatchObject({
      id,
      name: "My gas",
      description: "Mine",
      formula: "C2H6",
    });
    expect(saved.molecules).toHaveLength(2);
    expect(saved.overwrite("missing", ethane.molecule)).toBe(false);
  });

  it("runs a follow-on step only after a successful save", () => {
    const saved = useSavedStore();
    let ran = 0;
    saved.startSaving(createMolecule("C"), "methane", { then: () => ran++ });
    saved.cancelEditing();
    expect(ran).toBe(0);

    saved.startSaving(createMolecule("C"), "methane", { then: () => ran++ });
    const { savedId } = saved.submit({ name: "methane", description: "" });
    expect(ran).toBe(1);
    expect(savedId).toBe(saved.molecules[0]!.id);
  });
});
