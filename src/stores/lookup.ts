import { defineStore } from "pinia";
import { ref, watch } from "vue";
import type { Compound } from "../chem/pubchem";
import { chemClient, pubchemClient } from "../chem/services";
import { withBondStereo, withParity, type Molecule } from "../core/molecule";
import { compoundKey } from "../core/stereo";
import { useMoleculeStore } from "./molecule";

export type Lookup =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | {
      readonly status: "found";
      readonly compound: Compound;
      /** Only found once the stereo was left out of the search */
      readonly ignoringStereo?: boolean;
    }
  | { readonly status: "not-found" }
  | { readonly status: "error"; readonly message: string };

/** The molecule with its stereocentres and E/Z bonds unspecified */
function withoutStereo(molecule: Molecule): Molecule {
  return {
    ...molecule,
    atoms: molecule.atoms.map((atom) => withParity(atom, null)),
    bonds: molecule.bonds.map((bond) => withBondStereo(bond, null)),
  };
}

/** Wait for editing to pause before asking PubChem */
export const LOOKUP_DELAY_MS = 500;

/** Whether the current molecule is a known compound on PubChem */
export const useLookupStore = defineStore("lookup", () => {
  const molecule = useMoleculeStore();
  const state = ref<Lookup>({ status: "idle" });

  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | null = null;
  let request = 0;

  async function run(target: Molecule) {
    const token = ++request;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;

    if (target.atoms.length === 0) {
      state.value = { status: "idle" };
      return;
    }
    state.value = { status: "loading" };

    try {
      const smiles = await chemClient().smiles(target);
      let result: Lookup = await pubchemClient().lookup(smiles, signal);
      // PubChem often has a compound only without its stereo (a rare ion,
      // say), which still gives it a name
      const stereo =
        target.atoms.some((atom) => atom.parity) ||
        target.bonds.some((bond) => bond.stereo);
      if (result.status === "not-found" && stereo) {
        const flat = await chemClient().smiles(withoutStereo(target));
        const retried = await pubchemClient().lookup(flat, signal);
        if (retried.status === "found") {
          result = { ...retried, ignoringStereo: true };
        }
      }
      if (token === request) {
        state.value = result;
      }
    } catch (error) {
      // A newer molecule superseded this lookup
      if (token !== request || signal.aborted) {
        return;
      }
      console.warn(error);
      state.value = {
        status: "error",
        message: "Couldn't reach PubChem",
      };
    }
  }

  function schedule() {
    clearTimeout(timer);
    // Hide the previous molecule's result straight away
    state.value = molecule.isEmpty ? { status: "idle" } : { status: "loading" };
    timer = setTimeout(() => void run(molecule.molecule), LOOKUP_DELAY_MS);
  }

  function retry() {
    clearTimeout(timer);
    void run(molecule.molecule);
  }

  // Adding or removing hydrogens doesn't change the compound, so it keeps
  // the current result rather than asking again
  watch(() => compoundKey(molecule.molecule), schedule, { immediate: true });

  return { state, retry };
});
