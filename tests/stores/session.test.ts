import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { renumber } from "../../src/core/serialise";
import { useMoleculeStore } from "../../src/stores/molecule";
import { useSavedStore } from "../../src/stores/saved";
import { useSessionStore } from "../../src/stores/session";

describe("session store", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it("is clean when unchanged since opened, and dirty after an edit", () => {
    const molecule = useMoleculeStore();
    const session = useSessionStore();
    molecule.load(createMolecule("C"));
    session.track({ kind: "starter", title: "Methane" });
    expect(session.isDirty).toBe(false);

    molecule.addAtom(molecule.molecule.atoms[0]!.id, "O");
    expect(session.isDirty).toBe(true);

    molecule.undo();
    expect(session.isDirty).toBe(false);
  });

  it("compares structure, not ids", () => {
    const molecule = useMoleculeStore();
    const session = useSessionStore();
    molecule.reset(createMolecule("C"));
    session.track({ kind: "new" });
    molecule.reset(renumber(createMolecule("C"), 40));

    expect(session.isDirty).toBe(false);
  });

  it("finds the My molecules entry it came from, while it exists", () => {
    const molecule = useMoleculeStore();
    const saved = useSavedStore();
    const session = useSessionStore();
    const id = saved.save(createMolecule("C"), {
      name: "gas",
      description: "",
    })!;
    molecule.load(createMolecule("C"));
    session.track({ kind: "saved", id });

    expect(session.savedEntry?.name).toBe("gas");
    saved.remove(id);
    expect(session.savedEntry).toBeNull();
  });

  it("survives a reload", () => {
    const molecule = useMoleculeStore();
    molecule.reset(createMolecule("C"));
    useSessionStore().track({ kind: "file", name: "gas.molecule.json" });

    setActivePinia(createPinia());
    useMoleculeStore().reset(createMolecule("C"));
    const session = useSessionStore();
    session.restore();

    expect(session.origin).toEqual({ kind: "file", name: "gas.molecule.json" });
    expect(session.isDirty).toBe(false);
  });
});
