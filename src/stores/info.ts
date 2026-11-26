import { defineStore } from "pinia";
import { computed, shallowRef, watch } from "vue";
import type { StructureDiagram } from "../chem/chemistry";
import { chemClient } from "../chem/services";
import { molarMass, molecularFormula } from "../core/formula";
import { fillableSlots } from "../core/menus";
import { compoundKey } from "../core/molecule";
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

  // A 2D drawing from the chemistry worker. Hydrogens aren't drawn, so it's
  // only redrawn when the rest of the structure changes; the old drawing
  // stays up until the new one arrives.
  const diagram = shallowRef<StructureDiagram | null>(null);
  let request = 0;
  watch(
    () => compoundKey(molecule.molecule),
    async () => {
      const token = ++request;
      try {
        const drawn = await chemClient().diagram(molecule.molecule);
        if (token === request) {
          diagram.value = drawn;
        }
      } catch (error) {
        console.warn(error);
        if (token === request) {
          diagram.value = null;
        }
      }
    },
    { immediate: true },
  );

  return {
    name,
    localName,
    nameFromPubChem,
    formula,
    mass,
    emptySlots,
    diagram,
  };
});
