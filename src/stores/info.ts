import { defineStore } from "pinia";
import { computed } from "vue";
import { molarMass, molecularFormula } from "../core/formula";
import { fillableSlots } from "../core/menus";
import { iupacName } from "../core/naming/namer";
import { useLookupStore } from "./lookup";
import { useMoleculeStore } from "./molecule";

/** Everything the info panel shows about the current molecule */
export const useInfoStore = defineStore("info", () => {
  const molecule = useMoleculeStore();
  const lookup = useLookupStore();

  /** Our systematic name, from the local namer */
  const localName = computed(() => iupacName(molecule.molecule));
  /** Name to show: ours, or PubChem's when ours isn't available */
  const name = computed(() => {
    if (localName.value) {
      return localName.value;
    }
    return lookup.state.status === "found"
      ? lookup.state.compound.iupacName
      : null;
  });
  const nameFromPubChem = computed(
    () => !localName.value && name.value !== null,
  );
  const formula = computed(() => molecularFormula(molecule.molecule));
  const mass = computed(() => molarMass(molecule.molecule));
  const emptySlots = computed(() => fillableSlots(molecule.molecule));

  return { name, localName, nameFromPubChem, formula, mass, emptySlots };
});
