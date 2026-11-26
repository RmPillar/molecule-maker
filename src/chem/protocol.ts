import type { Vec3 } from "../core/layout/vec";
import type { AtomId, Molecule } from "../core/molecule";
import type { StereoAnalysis, StructureDiagram } from "./chemistry";

// Messages between the main thread and the chemistry worker

export type ChemRequest =
  | { id: number; type: "smiles"; molecule: Molecule }
  | { id: number; type: "conformer"; molecule: Molecule }
  | { id: number; type: "flat"; molecule: Molecule }
  | { id: number; type: "diagram"; molecule: Molecule }
  | { id: number; type: "smilesDiagram"; smiles: string }
  | { id: number; type: "stereo"; molecule: Molecule }
  | { id: number; type: "parse"; smiles: string };

export interface ChemResults {
  smiles: string;
  /** Layout entries, or null if no conformer could be found */
  conformer: [AtomId, Vec3][] | null;
  /** Flat layout entries, or null if an atom couldn't be placed */
  flat: [AtomId, Vec3][] | null;
  /** A molecule parsed from SMILES */
  parse: Molecule;
  /** A 2D drawing, or null for an empty molecule */
  diagram: StructureDiagram | null;
  /** A 2D drawing from SMILES */
  smilesDiagram: StructureDiagram | null;
  /** Stereocentres and stereo double bonds, with their CIP labels */
  stereo: StereoAnalysis;
}

export type ChemResponse =
  | { id: number; ok: true; result: ChemResults[keyof ChemResults] }
  | { id: number; ok: false; error: string };
