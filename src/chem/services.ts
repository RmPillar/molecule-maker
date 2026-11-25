import { ChemClient } from "./chemClient";
import { PubChemClient } from "./pubchem";

// One chemistry worker and one PubChem cache for the whole app, created on
// first use. Tests replace this module with vi.mock.

let chem: ChemClient | null = null;
let pubchem: PubChemClient | null = null;

export function chemClient(): ChemClient {
  return (chem ??= new ChemClient());
}

export function pubchemClient(): PubChemClient {
  return (pubchem ??= new PubChemClient());
}
