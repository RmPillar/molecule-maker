/** Sections of the library, in the order they're shown */
export const LIBRARY_GROUPS = [
  { id: "everyday", title: "Everyday molecules" },
  { id: "sugars", title: "Sugars" },
  { id: "amino-acids", title: "Amino acids" },
  { id: "dna", title: "DNA and RNA building blocks" },
] as const;

export type LibraryGroup = (typeof LIBRARY_GROUPS)[number]["id"];

/** Starter molecules, stored as SMILES and built with hydrogens filled in */
export interface LibraryEntry {
  readonly id: string;
  readonly group: LibraryGroup;
  /** The everyday name */
  readonly title: string;
  readonly smiles: string;
  readonly blurb: string;
}

export const LIBRARY: readonly LibraryEntry[] = [
  {
    id: "methane",
    group: "everyday",
    title: "Methane",
    smiles: "C",
    blurb: "Natural gas; the simplest hydrocarbon",
  },
  {
    id: "ethane",
    group: "everyday",
    title: "Ethane",
    smiles: "CC",
    blurb: "Two carbons joined by a single bond",
  },
  {
    id: "propane",
    group: "everyday",
    title: "Propane",
    smiles: "CCC",
    blurb: "Camping and barbecue gas",
  },
  {
    id: "butane",
    group: "everyday",
    title: "Butane",
    smiles: "CCCC",
    blurb: "Lighter fuel",
  },
  {
    id: "isobutane",
    group: "everyday",
    title: "Isobutane",
    smiles: "CC(C)C",
    blurb: "A branched isomer of butane, used in fridges",
  },
  {
    id: "ethene",
    group: "everyday",
    title: "Ethene",
    smiles: "C=C",
    blurb: "Ripens fruit; the building block of polythene",
  },
  {
    id: "ethyne",
    group: "everyday",
    title: "Ethyne",
    smiles: "C#C",
    blurb: "Acetylene, burned in welding torches",
  },
  {
    id: "ethanol",
    group: "everyday",
    title: "Ethanol",
    smiles: "CCO",
    blurb: "The alcohol in drinks and hand gel",
  },
  {
    id: "methanal",
    group: "everyday",
    title: "Methanal",
    smiles: "C=O",
    blurb: "Formaldehyde, a preservative",
  },
  {
    id: "propanone",
    group: "everyday",
    title: "Propanone",
    smiles: "CC(C)=O",
    blurb: "Acetone, in nail varnish remover",
  },
  {
    id: "ethanoic-acid",
    group: "everyday",
    title: "Ethanoic acid",
    smiles: "CC(O)=O",
    blurb: "Acetic acid, which makes vinegar sour",
  },
  {
    id: "methylamine",
    group: "everyday",
    title: "Methylamine",
    smiles: "CN",
    blurb: "The simplest amine; smells fishy",
  },
  {
    id: "chloromethane",
    group: "everyday",
    title: "Chloromethane",
    smiles: "CCl",
    blurb: "A simple haloalkane",
  },
  {
    id: "cyclohexane",
    group: "everyday",
    title: "Cyclohexane",
    smiles: "C1CCCCC1",
    blurb: "A six-carbon ring; a common solvent",
  },
  {
    id: "benzene",
    group: "everyday",
    title: "Benzene",
    smiles: "c1ccccc1",
    blurb: "The classic aromatic ring",
  },
  // Biological molecules. Stereochemistry isn't modelled, so these are the
  // structures without their 3D handedness (e.g. glucose, not D-glucose).
  // Phosphorus here only makes three bonds, so phosphate groups (and with
  // them full nucleotides) can't be built; the bases and a nucleoside can.
  {
    id: "glucose",
    group: "sugars",
    title: "Glucose",
    smiles: "OCC1OC(O)C(O)C(O)C1O",
    blurb: "Blood sugar; the fuel cells burn for energy",
  },
  {
    id: "fructose",
    group: "sugars",
    title: "Fructose",
    smiles: "OCC1(O)OCC(O)C(O)C1O",
    blurb: "Fruit sugar, sweeter than glucose",
  },
  {
    id: "deoxyribose",
    group: "sugars",
    title: "Deoxyribose",
    smiles: "OCC1OC(O)CC1O",
    blurb: "The sugar in DNA's backbone",
  },
  {
    id: "glycine",
    group: "amino-acids",
    title: "Glycine",
    smiles: "NCC(=O)O",
    blurb: "The simplest amino acid",
  },
  {
    id: "alanine",
    group: "amino-acids",
    title: "Alanine",
    smiles: "CC(N)C(=O)O",
    blurb: "Glycine with a methyl side chain",
  },
  {
    id: "serine",
    group: "amino-acids",
    title: "Serine",
    smiles: "OCC(N)C(=O)O",
    blurb: "An amino acid with an alcohol side chain",
  },
  {
    id: "cysteine",
    group: "amino-acids",
    title: "Cysteine",
    smiles: "SCC(N)C(=O)O",
    blurb: "Its sulfur links protein chains together",
  },
  {
    id: "phenylalanine",
    group: "amino-acids",
    title: "Phenylalanine",
    smiles: "NC(Cc1ccccc1)C(=O)O",
    blurb: "An amino acid carrying a benzene ring",
  },
  {
    id: "tryptophan",
    group: "amino-acids",
    title: "Tryptophan",
    smiles: "NC(Cc1c[nH]c2ccccc12)C(=O)O",
    blurb: "The largest amino acid; found in turkey",
  },
  {
    id: "adenine",
    group: "dna",
    title: "Adenine (A)",
    smiles: "Nc1ncnc2[nH]cnc12",
    blurb: "DNA base; pairs with thymine",
  },
  {
    id: "thymine",
    group: "dna",
    title: "Thymine (T)",
    smiles: "Cc1c[nH]c(=O)[nH]c1=O",
    blurb: "DNA base; pairs with adenine",
  },
  {
    id: "guanine",
    group: "dna",
    title: "Guanine (G)",
    smiles: "Nc1nc2[nH]cnc2c(=O)[nH]1",
    blurb: "DNA base; pairs with cytosine",
  },
  {
    id: "cytosine",
    group: "dna",
    title: "Cytosine (C)",
    smiles: "Nc1cc[nH]c(=O)n1",
    blurb: "DNA base; pairs with guanine",
  },
  {
    id: "uracil",
    group: "dna",
    title: "Uracil (U)",
    smiles: "O=c1cc[nH]c(=O)[nH]1",
    blurb: "RNA's base in place of thymine",
  },
  {
    id: "thymidine",
    group: "dna",
    title: "Thymidine",
    smiles: "Cc1cn(C2CC(O)C(CO)O2)c(=O)[nH]c1=O",
    blurb: "A DNA nucleoside: thymine joined to deoxyribose",
  },
];
