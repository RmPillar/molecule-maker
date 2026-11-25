/** Starter molecules, stored as SMILES and built with hydrogens filled in */
export interface LibraryEntry {
  readonly id: string;
  /** The everyday name */
  readonly title: string;
  readonly smiles: string;
  readonly blurb: string;
}

export const LIBRARY: readonly LibraryEntry[] = [
  {
    id: "methane",
    title: "Methane",
    smiles: "C",
    blurb: "Natural gas; the simplest hydrocarbon",
  },
  {
    id: "ethane",
    title: "Ethane",
    smiles: "CC",
    blurb: "Two carbons joined by a single bond",
  },
  {
    id: "propane",
    title: "Propane",
    smiles: "CCC",
    blurb: "Camping and barbecue gas",
  },
  { id: "butane", title: "Butane", smiles: "CCCC", blurb: "Lighter fuel" },
  {
    id: "isobutane",
    title: "Isobutane",
    smiles: "CC(C)C",
    blurb: "A branched isomer of butane, used in fridges",
  },
  {
    id: "ethene",
    title: "Ethene",
    smiles: "C=C",
    blurb: "Ripens fruit; the building block of polythene",
  },
  {
    id: "ethyne",
    title: "Ethyne",
    smiles: "C#C",
    blurb: "Acetylene, burned in welding torches",
  },
  {
    id: "ethanol",
    title: "Ethanol",
    smiles: "CCO",
    blurb: "The alcohol in drinks and hand gel",
  },
  {
    id: "methanal",
    title: "Methanal",
    smiles: "C=O",
    blurb: "Formaldehyde, a preservative",
  },
  {
    id: "propanone",
    title: "Propanone",
    smiles: "CC(C)=O",
    blurb: "Acetone, in nail varnish remover",
  },
  {
    id: "ethanoic-acid",
    title: "Ethanoic acid",
    smiles: "CC(O)=O",
    blurb: "Acetic acid, which makes vinegar sour",
  },
  {
    id: "methylamine",
    title: "Methylamine",
    smiles: "CN",
    blurb: "The simplest amine; smells fishy",
  },
  {
    id: "chloromethane",
    title: "Chloromethane",
    smiles: "CCl",
    blurb: "A simple haloalkane",
  },
  {
    id: "cyclohexane",
    title: "Cyclohexane",
    smiles: "C1CCCCC1",
    blurb: "A six-carbon ring; a common solvent",
  },
  {
    id: "benzene",
    title: "Benzene",
    smiles: "c1ccccc1",
    blurb: "The classic aromatic ring",
  },
];
