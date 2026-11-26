import type { Layout } from "../core/layout/layout";
import type { StereoAnalysis, StructureDiagram } from "./chemistry";
import type { Molecule } from "../core/molecule";
import type { ChemRequest, ChemResponse, ChemResults } from "./protocol";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type Pending = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

// Results are cached per molecule structure (ids included, since layouts are keyed by id)
const CACHE_LIMIT = 100;

/**
 * Runs OpenChemLib in a Web Worker so conformer generation never blocks the
 * UI. The worker (and its ~2.5 MB of code and tables) loads on first use.
 */
export class ChemClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private cache = new Map<string, Promise<unknown>>();

  smiles(molecule: Molecule): Promise<string> {
    return this.request<"smiles">({ type: "smiles", molecule });
  }

  async conformer(molecule: Molecule): Promise<Layout | null> {
    const entries = await this.request<"conformer">({
      type: "conformer",
      molecule,
    });
    return entries ? new Map(entries) : null;
  }

  /** Flat positions, as in the 2D drawing */
  async flat(molecule: Molecule): Promise<Layout | null> {
    const entries = await this.request<"flat">({ type: "flat", molecule });
    return entries ? new Map(entries) : null;
  }

  /** A 2D skeletal drawing of the molecule */
  diagram(molecule: Molecule): Promise<StructureDiagram | null> {
    return this.request<"diagram">({ type: "diagram", molecule });
  }

  /** A 2D drawing straight from SMILES (cheaper than parsing it first) */
  smilesDiagram(smiles: string): Promise<StructureDiagram | null> {
    return this.request<"smilesDiagram">({ type: "smilesDiagram", smiles });
  }

  /** Stereocentres and stereo double bonds, with their R/S and E/Z */
  stereo(molecule: Molecule): Promise<StereoAnalysis> {
    return this.request<"stereo">({ type: "stereo", molecule });
  }

  /** Parses SMILES into a molecule (implicit hydrogens left as empty slots) */
  parse(smiles: string): Promise<Molecule> {
    return this.request<"parse">({ type: "parse", smiles });
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    for (const { reject } of this.pending.values()) {
      reject(new Error("Chemistry worker stopped"));
    }
    this.pending.clear();
  }

  private request<T extends keyof ChemResults>(
    message: DistributiveOmit<Extract<ChemRequest, { type: T }>, "id">,
  ): Promise<ChemResults[T]> {
    const key =
      "molecule" in message
        ? `${message.type}:${JSON.stringify([message.molecule.atoms, message.molecule.bonds])}`
        : `${message.type}:${message.smiles}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached as Promise<ChemResults[T]>;
    }

    const id = this.nextId++;
    const promise = new Promise<ChemResults[T]>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.getWorker().postMessage({ ...message, id } as ChemRequest);
    });

    this.cache.set(key, promise);
    promise.catch(() => this.cache.delete(key));
    if (this.cache.size > CACHE_LIMIT) {
      this.cache.delete(this.cache.keys().next().value!);
    }
    return promise;
  }

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL("./chem.worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker.onmessage = ({ data }: MessageEvent<ChemResponse>) => {
        const pending = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.ok) {
          pending?.resolve(data.result);
        } else {
          pending?.reject(new Error(data.error));
        }
      };
    }
    return this.worker;
  }
}
