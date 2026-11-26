import { defineStore } from "pinia";
import { computed, shallowRef, watch } from "vue";
import type { StructureDiagram } from "../chem/chemistry";
import { chemClient } from "../chem/services";
import { chargeLabel } from "../core/elements";
import { molarMass, molecularFormula } from "../core/formula";
import { netCharge } from "../core/molecule";
import { fillableSlots } from "../core/menus";
import { structureKey } from "../core/serialise";
import { compoundKey } from "../core/stereo";
import { iupacName, type StereoLabels } from "../core/naming/namer";
import { useLookupStore } from "./lookup";
import { useMoleculeStore } from "./molecule";
import { useSavedStore } from "./saved";
import { useStereoStore } from "./stereo";

/** Everything the info panel shows about the current molecule */
export const useInfoStore = defineStore("info", () => {
  const molecule = useMoleculeStore();
  const lookup = useLookupStore();
  const saved = useSavedStore();

  const stereo = useStereoStore();

  /**
   * Our systematic name, from the local namer, with R/S and E/Z for the
   * stereo that's specified. Those labels come from the chemistry worker;
   * until they arrive for a just-changed molecule, the previous name stays
   * rather than flickering.
   */
  let lastName: string | null = null;
  const localName = computed(() => {
    const current = molecule.molecule;
    const specified =
      current.atoms.some((atom) => atom.parity) ||
      current.bonds.some((bond) => bond.stereo);
    if (!specified) {
      return (lastName = iupacName(current));
    }
    if (!stereo.ready) {
      return lastName;
    }
    const labels: StereoLabels = {
      centres: new Map(
        stereo.analysis.centres.flatMap((c) =>
          c.label ? [[c.atomId, c.label] as const] : [],
        ),
      ),
      bonds: new Map(
        stereo.analysis.bonds.flatMap((b) =>
          b.label ? [[b.bondId, b.label] as const] : [],
        ),
      ),
    };
    return (lastName = iupacName(current, labels));
  });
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
  /**
   * A friendlier name to lead with: what the user saved this structure as,
   * or PubChem's common name ("Histidine"). Null when neither adds anything
   * beyond the systematic name.
   */
  const displayName = computed(() => {
    const key = structureKey(molecule.molecule);
    const entry = saved.molecules.find((s) => structureKey(s.molecule) === key);
    // Saving without a name stores the formula, which isn't a chosen name
    if (entry && entry.name !== entry.formula) {
      return entry.name;
    }
    if (lookup.state.status !== "found") {
      return null;
    }
    const { title, iupacName } = lookup.state.compound;
    const systematic = [name.value, iupacName].map((n) => n?.toLowerCase());
    return title.startsWith("CID ") || systematic.includes(title.toLowerCase())
      ? null
      : title;
  });
  const formula = computed(() => molecularFormula(molecule.molecule));
  /** Net charge as a superscript label ("−", "2+"), empty when neutral */
  const charge = computed(() => chargeLabel(netCharge(molecule.molecule)));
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
    displayName,
    localName,
    nameFromPubChem,
    formula,
    charge,
    mass,
    emptySlots,
    diagram,
  };
});
