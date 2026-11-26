import { defineStore } from "pinia";
import { computed, shallowRef, watch } from "vue";
import type { StereoAnalysis } from "../chem/chemistry";
import { chemClient } from "../chem/services";
import { getBond, type AtomId, type BondId } from "../core/molecule";
import {
  bondStereoForHeavy,
  compoundKey,
  parityForHeavy,
} from "../core/stereo";
import { useMoleculeStore } from "./molecule";

export type CentreLabel = "R" | "S";
export type BondLabel = "E" | "Z";

const EMPTY: StereoAnalysis = { centres: [], bonds: [] };

/**
 * Which atoms are stereocentres and which double bonds can be cis/trans,
 * with their R/S and E/Z, from the chemistry worker. Refreshed when the
 * structure (not just its hydrogens) changes; menus and the name read it.
 */
export const useStereoStore = defineStore("stereo", () => {
  const molecule = useMoleculeStore();
  const analysis = shallowRef<StereoAnalysis>(EMPTY);
  /** The structure the analysis is for, so a stale one isn't used */
  const analysedKey = shallowRef<string | null>(null);
  const currentKey = computed(() => compoundKey(molecule.molecule));
  const ready = computed(() => analysedKey.value === currentKey.value);

  let request = 0;
  watch(
    currentKey,
    async (key) => {
      const token = ++request;
      try {
        const result = await chemClient().stereo(molecule.molecule);
        if (token === request) {
          analysis.value = result;
          analysedKey.value = key;
        }
      } catch (error) {
        console.warn(error);
        if (token === request) {
          analysis.value = EMPTY;
          analysedKey.value = key;
        }
      }
    },
    { immediate: true },
  );

  const centre = (atomId: AtomId) =>
    ready.value
      ? (analysis.value.centres.find((c) => c.atomId === atomId) ?? null)
      : null;
  const bond = (bondId: BondId) =>
    ready.value
      ? (analysis.value.bonds.find((b) => b.bondId === bondId) ?? null)
      : null;

  /** Makes a stereocentre R or S, or unspecified (null) */
  function setCentre(atomId: AtomId, label: CentreLabel | null) {
    const info = centre(atomId);
    if (label === null) {
      molecule.setAtomParity(atomId, null);
      return;
    }
    if (!info?.ifCw) {
      return;
    }
    const heavy = info.ifCw === label ? "cw" : "ccw";
    molecule.setAtomParity(
      atomId,
      parityForHeavy(molecule.molecule, atomId, heavy),
    );
  }

  /** Makes a double bond E or Z, or unspecified (null) */
  function setBond(bondId: BondId, label: BondLabel | null) {
    const info = bond(bondId);
    if (label === null) {
      molecule.setBondStereo(bondId, null);
      return;
    }
    if (!info?.ifCis) {
      return;
    }
    const heavy = info.ifCis === label ? "cis" : "trans";
    molecule.setBondStereo(
      bondId,
      bondStereoForHeavy(
        molecule.molecule,
        getBond(molecule.molecule, bondId),
        heavy,
      ),
    );
  }

  return { analysis, ready, centre, bond, setCentre, setBond };
});
