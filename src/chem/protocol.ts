import type { Vec3 } from "../core/layout/vec";
import type { AtomId, Molecule } from "../core/molecule";
import type { StructureDiagram } from "./chemistry";

// Messages between the main thread and the chemistry worker

export type ChemRequest =
  | { id: number; type: "smiles"; molecule: Molecule }
  | { id: number; type: "conformer"; molecule: Molecule }
  | { id: number; type: "diagram"; molecule: Molecule }
  | { id: number; type: "parse"; smiles: string };

export interface ChemResults {
  smiles: string;
  /** Layout entries, or null if no conformer could be found */
  conformer: [AtomId, Vec3][] | null;
  /** A molecule parsed from SMILES */
  parse: Molecule;
  /** A 2D drawing, or null for an empty molecule */
  diagram: StructureDiagram | null;
}

export type ChemResponse =
  | { id: number; ok: true; result: ChemResults[keyof ChemResults] }
  | { id: number; ok: false; error: string };
