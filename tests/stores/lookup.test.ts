import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";

const smiles = vi.fn();
const lookup = vi.fn();
vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ smiles }),
  pubchemClient: () => ({ lookup }),
}));

const { LOOKUP_DELAY_MS, useLookupStore } =
  await import("../../src/stores/lookup");
const { useMoleculeStore } = await import("../../src/stores/molecule");

const ETHANOL = {
  status: "found",
  compound: {
    cid: 702,
    title: "Ethanol",
    iupacName: "ethanol",
    description: null,
    pageUrl: "",
  },
} as const;

describe("lookup store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setActivePinia(createPinia());
    smiles.mockReset().mockResolvedValue("CCO");
    lookup.mockReset().mockResolvedValue(ETHANOL);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is idle for an empty molecule", async () => {
    const store = useLookupStore();
    await vi.runAllTimersAsync();

    expect(store.state).toEqual({ status: "idle" });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("waits for edits to pause, then looks the molecule up", async () => {
    const molecule = useMoleculeStore();
    const store = useLookupStore();

    molecule.start("C");
    await vi.advanceTimersByTimeAsync(0);
    expect(store.state).toEqual({ status: "loading" });
    await vi.advanceTimersByTimeAsync(LOOKUP_DELAY_MS / 2);
    molecule.addAtom(1, "O");
    await vi.advanceTimersByTimeAsync(LOOKUP_DELAY_MS);

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(store.state).toEqual(ETHANOL);
  });

  it("keeps its result when only hydrogens change", async () => {
    const molecule = useMoleculeStore();
    const store = useLookupStore();

    molecule.start("C");
    molecule.addAtom(1, "O");
    await vi.runAllTimersAsync();
    expect(lookup).toHaveBeenCalledTimes(1);

    molecule.addAtom(1, "H");
    molecule.fillHydrogens();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.state).toEqual(ETHANOL);
    molecule.undo();
    molecule.undo();
    await vi.runAllTimersAsync();

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(store.state).toEqual(ETHANOL);
  });

  it("ignores a slow answer for a molecule that has since changed", async () => {
    const molecule = useMoleculeStore();
    const store = useLookupStore();
    let answerFirst!: (value: unknown) => void;
    lookup.mockImplementationOnce(
      () => new Promise((resolve) => (answerFirst = resolve)),
    );
    lookup.mockResolvedValueOnce({ status: "not-found" });

    molecule.start("C");
    await vi.advanceTimersByTimeAsync(LOOKUP_DELAY_MS);
    molecule.addAtom(1, "Cl");
    await vi.advanceTimersByTimeAsync(LOOKUP_DELAY_MS);
    answerFirst(ETHANOL);
    await vi.runAllTimersAsync();

    expect(store.state).toEqual({ status: "not-found" });
  });

  it("reports errors and retries on request", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const molecule = useMoleculeStore();
    const store = useLookupStore();
    lookup.mockRejectedValueOnce(new Error("503"));

    molecule.reset(createMolecule("C"));
    await vi.advanceTimersByTimeAsync(LOOKUP_DELAY_MS);
    expect(store.state).toEqual({
      status: "error",
      message: "Couldn't reach PubChem",
    });

    store.retry();
    await vi.runAllTimersAsync();
    expect(store.state).toEqual(ETHANOL);
  });

  it("searches again without stereo when the exact compound isn't found", async () => {
    const molecule = useMoleculeStore();
    const store = useLookupStore();
    molecule.reset(createMolecule("C"));
    molecule.reset({
      ...molecule.molecule,
      atoms: molecule.molecule.atoms.map((atom) =>
        atom.element === "C" ? { ...atom, parity: "cw" as const } : atom,
      ),
    });
    smiles.mockImplementation(async (target) =>
      target.atoms.some((atom: { parity?: string }) => atom.parity)
        ? "[C@H]"
        : "C",
    );
    lookup.mockImplementation(async (s: string) =>
      s === "C" ? ETHANOL : { status: "not-found" },
    );
    await vi.runAllTimersAsync();

    expect(lookup.mock.calls.map(([s]) => s)).toEqual(["[C@H]", "C"]);
    expect(store.state).toEqual({ ...ETHANOL, ignoringStereo: true });
  });

  it("doesn't search again for a molecule without stereo", async () => {
    const store = useLookupStore();
    useMoleculeStore().reset(createMolecule("C"));
    lookup.mockResolvedValue({ status: "not-found" });
    await vi.runAllTimersAsync();

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(store.state.status).toBe("not-found");
  });
});
