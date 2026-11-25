import { MoleculeBuilder } from "../core/builder";
import type { Molecule } from "../core/molecule";

/**
 * Hand-built molecules for development (`?demo=<name>` in the dev server)
 * and as layout test fixtures. Superseded by the library in phase 8.
 */
export const DEMOS: Record<string, () => Molecule> = {
  hexane() {
    const b = new MoleculeBuilder();
    b.chain(1, 5);
    return b.fill().molecule;
  },

  // 2,2,4-trimethylpentane (isooctane)
  isooctane() {
    const b = new MoleculeBuilder();
    const [c2, , c4] = b.chain(1, 4) as [number, number, number, number];
    b.add(c2);
    b.add(c2);
    b.add(c4);
    return b.fill().molecule;
  },

  // 2,2,3,3-tetramethylbutane: as crowded as an acyclic alkane gets
  crowded() {
    const b = new MoleculeBuilder();
    const [c2, c3] = b.chain(1, 3) as [number, number, number];
    for (const c of [c2, c2, c3, c3]) {
      b.add(c);
    }
    return b.fill().molecule;
  },

  propan2ol() {
    const b = new MoleculeBuilder();
    const [c2] = b.chain(1, 2) as [number, number];
    b.add(c2, "O");
    return b.fill().molecule;
  },

  ethanoicAcid() {
    const b = new MoleculeBuilder();
    const c2 = b.add(1);
    const o1 = b.add(c2, "O");
    b.add(c2, "O");
    return b.order(c2, o1, 2).fill().molecule;
  },

  // pent-1-en-4-yne
  unsaturated() {
    const b = new MoleculeBuilder();
    const [c2, , c4, c5] = b.chain(1, 4) as [number, number, number, number];
    return b.order(1, c2, 2).order(c4, c5, 3).fill().molecule;
  },

  methylbenzene() {
    const b = new MoleculeBuilder();
    b.ring(1, "benzene");
    return b.fill().molecule;
  },

  // (2-cyclohexylethyl)benzene: a chain between two rings
  rings() {
    const b = new MoleculeBuilder();
    b.ring(1, "benzene");
    const [c2] = b.chain(1, 1) as [number];
    b.ring(c2, "cyclohexane");
    return b.fill().molecule;
  },

  cyclopropylmethanol() {
    const b = new MoleculeBuilder();
    b.ring(1, "cyclopropane");
    b.add(1, "O");
    return b.fill().molecule;
  },

  // An ester: outside the local namer's scope
  methylAcetate() {
    const b = new MoleculeBuilder();
    const c2 = b.add(1);
    b.add(b.add(c2, "O"));
    const o = b.add(c2, "O");
    return b.order(c2, o, 2).fill().molecule;
  },

  haloalkane() {
    const b = new MoleculeBuilder();
    const [c2, c3] = b.chain(1, 2) as [number, number];
    b.add(1, "Cl");
    b.add(c2, "Br");
    b.add(c3, "I");
    b.add(c3, "F");
    return b.fill().molecule;
  },
};

/** The demo named by `?demo=<name>` in the page URL, if any */
export function demoFromUrl(): Molecule | undefined {
  const name = new URLSearchParams(window.location.search).get("demo");
  return name ? DEMOS[name]?.() : undefined;
}
