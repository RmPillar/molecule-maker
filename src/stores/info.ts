import { defineStore } from "pinia";
import { computed } from "vue";
import { molarMass, molecularFormula } from "../core/formula";
import { fillableSlots } from "../core/menus";
import { iupacName } from "../core/naming/namer";
import { useMoleculeStore } from "./molecule";

/** Everything the info panel shows about the current molecule */
export const useInfoStore = defineStore("info", () => {
  const molecule = useMoleculeStore();

  const name = computed(() => iupacName(molecule.molecule));
  const formula = computed(() => molecularFormula(molecule.molecule));
  const mass = computed(() => molarMass(molecule.molecule));
  const emptySlots = computed(() => fillableSlots(molecule.molecule));

  return { name, formula, mass, emptySlots };
});
