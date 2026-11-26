/**
 * Expected systematic names (IUPAC 2013 recommendations) for the local
 * namer. `pubchem` records PubChem's name where it differs beyond
 * parentheses, usually a retained/trivial name or an older convention;
 * those come from scripts/check-names.ts and are documentation only.
 */
export interface NameFixture {
  smiles: string;
  name: string;
  pubchem?: string;
}

export const NAME_FIXTURES: NameFixture[] = [
  // Alkanes
  { smiles: "C", name: "methane" },
  { smiles: "CC", name: "ethane" },
  { smiles: "CCC", name: "propane" },
  { smiles: "CCCC", name: "butane" },
  { smiles: "CC(C)C", name: "2-methylpropane" },
  { smiles: "CCCCC", name: "pentane" },
  { smiles: "CC(C)CC", name: "2-methylbutane" },
  { smiles: "CC(C)(C)C", name: "2,2-dimethylpropane" },
  { smiles: "CCCCCC", name: "hexane" },
  { smiles: "CCC(C)CC", name: "3-methylpentane" },
  { smiles: "CC(C)C(C)C", name: "2,3-dimethylbutane" },
  { smiles: "CC(C)(C)CC", name: "2,2-dimethylbutane" },
  { smiles: "CCCCCCC", name: "heptane" },
  { smiles: "CCC(CC)CC", name: "3-ethylpentane" },
  { smiles: "CC(C)CC(C)(C)C", name: "2,2,4-trimethylpentane" },
  { smiles: "CC(C)(C)C(C)(C)C", name: "2,2,3,3-tetramethylbutane" },
  { smiles: "CCC(C)C(CC)CC", name: "3-ethyl-4-methylhexane" },
  { smiles: "CCC(C)(C)CC", name: "3,3-dimethylpentane" },
  { smiles: "CC(C)CCC(C)C", name: "2,5-dimethylhexane" },
  { smiles: "CCCCC(CC)CCC", name: "4-ethyloctane" },
  { smiles: "CCCC(CCC)CCCC", name: "4-propyloctane" },
  { smiles: "CCCC(C(C)C)CCC", name: "4-(propan-2-yl)heptane" },
  { smiles: "CCCCCCCCCC", name: "decane" },
  { smiles: "CCCCCCCCCCCC", name: "dodecane" },
  { smiles: "CCCCCCCCCCCCCCCCCCCC", name: "icosane" },
  { smiles: "CCCCCCCCCCCCCCCCCCCCCC", name: "docosane" },

  // Cycloalkanes
  { smiles: "C1CC1", name: "cyclopropane" },
  { smiles: "C1CCC1", name: "cyclobutane" },
  { smiles: "C1CCCC1", name: "cyclopentane" },
  { smiles: "C1CCCCC1", name: "cyclohexane" },
  { smiles: "CC1CCCCC1", name: "methylcyclohexane" },
  { smiles: "CC1CCCC(C)C1", name: "1,3-dimethylcyclohexane" },
  { smiles: "CCC1CC1", name: "ethylcyclopropane" },
  { smiles: "CCCC1CCCCC1", name: "propylcyclohexane" },
  { smiles: "CCCCCCCCC1CC1", name: "octylcyclopropane" },
  { smiles: "C1CC1C1CCCCC1", name: "cyclopropylcyclohexane" },
  { smiles: "C(C1CCCCC1)C1CCCCC1", name: "(cyclohexylmethyl)cyclohexane" },
  { smiles: "CCC(C)CC1CCCCC1", name: "(2-methylbutyl)cyclohexane" },

  // Alkenes and alkynes
  { smiles: "C=C", name: "ethene" },
  { smiles: "C#C", name: "ethyne", pubchem: "acetylene" },
  { smiles: "CC=C", name: "prop-1-ene" },
  { smiles: "CC#C", name: "prop-1-yne" },
  { smiles: "CCC=C", name: "but-1-ene" },
  { smiles: "CC=CC", name: "but-2-ene" },
  { smiles: "CCC#C", name: "but-1-yne" },
  { smiles: "C=CC=C", name: "buta-1,3-diene" },
  { smiles: "CC(C)=C", name: "2-methylprop-1-ene" },
  { smiles: "CC(=C)CC", name: "2-methylbut-1-ene" },
  { smiles: "CC(C)C#C", name: "3-methylbut-1-yne" },
  { smiles: "C=CCC#C", name: "pent-1-en-4-yne" },
  { smiles: "CC=CC=CC", name: "hexa-2,4-diene" },
  { smiles: "C=C=C", name: "propa-1,2-diene" },
  { smiles: "C=C(C)C=C", name: "2-methylbuta-1,3-diene" },
  { smiles: "CCC(=C)CC", name: "3-methylidenepentane" },
  { smiles: "C=C1CCCCC1", name: "methylidenecyclohexane" },
  { smiles: "C1=CCCCC1", name: "cyclohexene" },
  { smiles: "C1=CC=CCC1", name: "cyclohexa-1,3-diene" },
  {
    smiles: "CC1=CCCCC1",
    name: "1-methylcyclohex-1-ene",
    pubchem: "1-methylcyclohexene",
  },
  {
    smiles: "CC1CCCC=C1",
    name: "3-methylcyclohex-1-ene",
    pubchem: "3-methylcyclohexene",
  },
  { smiles: "C=CC1CCCCC1", name: "ethenylcyclohexane" },
  { smiles: "C=CCCl", name: "3-chloroprop-1-ene" },

  // Benzenes
  { smiles: "c1ccccc1", name: "benzene" },
  { smiles: "Cc1ccccc1", name: "methylbenzene", pubchem: "toluene" },
  { smiles: "CCc1ccccc1", name: "ethylbenzene" },
  { smiles: "CCCCc1ccccc1", name: "butylbenzene" },
  { smiles: "Cc1ccccc1C", name: "1,2-dimethylbenzene", pubchem: "1,2-xylene" },
  {
    smiles: "Cc1cccc(C)c1",
    name: "1,3-dimethylbenzene",
    pubchem: "1,3-xylene",
  },
  {
    smiles: "Cc1ccc(C)cc1",
    name: "1,4-dimethylbenzene",
    pubchem: "1,4-xylene",
  },
  { smiles: "Cc1cc(C)cc(C)c1", name: "1,3,5-trimethylbenzene" },
  { smiles: "CC(C)c1ccccc1", name: "(propan-2-yl)benzene", pubchem: "cumene" },
  {
    smiles: "CC(C)(C)c1ccccc1",
    name: "(2-methylpropan-2-yl)benzene",
    pubchem: "tert-butylbenzene",
  },
  { smiles: "CC(C)Cc1ccccc1", name: "(2-methylpropyl)benzene" },
  { smiles: "CCC(C)c1ccccc1", name: "(butan-2-yl)benzene" },
  { smiles: "C=Cc1ccccc1", name: "ethenylbenzene", pubchem: "styrene" },
  { smiles: "C#Cc1ccccc1", name: "ethynylbenzene" },
  {
    smiles: "C=CCc1ccccc1",
    name: "(prop-2-en-1-yl)benzene",
    pubchem: "prop-2-enylbenzene",
  },
  { smiles: "C1CCC(CC1)c1ccccc1", name: "cyclohexylbenzene" },
  { smiles: "ClCc1ccccc1", name: "(chloromethyl)benzene" },
  { smiles: "Clc1ccccc1", name: "chlorobenzene" },
  { smiles: "Brc1ccccc1", name: "bromobenzene" },
  { smiles: "Clc1ccccc1Cl", name: "1,2-dichlorobenzene" },
  { smiles: "Clc1ccc(Br)cc1", name: "1-bromo-4-chlorobenzene" },
  { smiles: "Cc1ccc(Cl)cc1", name: "1-chloro-4-methylbenzene" },
  { smiles: "COc1ccccc1", name: "methoxybenzene", pubchem: "anisole" },
  { smiles: "Oc1ccccc1", name: "phenol" },
  { smiles: "Cc1ccc(O)cc1", name: "4-methylphenol" },
  { smiles: "Oc1ccc(Cl)cc1", name: "4-chlorophenol" },
  { smiles: "Oc1ccccc1O", name: "benzene-1,2-diol" },
  { smiles: "Sc1ccccc1", name: "benzenethiol" },
  { smiles: "Nc1ccccc1", name: "aniline" },
  { smiles: "CNc1ccccc1", name: "N-methylaniline" },
  { smiles: "CN(C)c1ccccc1", name: "N,N-dimethylaniline" },
  { smiles: "OC(=O)c1ccccc1", name: "benzoic acid" },
  { smiles: "Cc1ccc(cc1)C(O)=O", name: "4-methylbenzoic acid" },
  { smiles: "Oc1ccc(cc1)C(O)=O", name: "4-hydroxybenzoic acid" },
  { smiles: "Nc1ccc(cc1)C(O)=O", name: "4-aminobenzoic acid" },
  {
    smiles: "OC(=O)c1ccc(cc1)C(O)=O",
    name: "benzene-1,4-dicarboxylic acid",
    pubchem: "terephthalic acid",
  },
  { smiles: "CC(=O)c1ccc(cc1)C(O)=O", name: "4-acetylbenzoic acid" },
  { smiles: "OC(=O)c1ccc(C=O)cc1", name: "4-formylbenzoic acid" },
  { smiles: "N#Cc1ccc(cc1)C(O)=O", name: "4-cyanobenzoic acid" },
  { smiles: "O=Cc1ccccc1", name: "benzaldehyde" },
  { smiles: "N#Cc1ccccc1", name: "benzonitrile" },
  { smiles: "OCc1ccccc1", name: "phenylmethanol" },
  {
    smiles: "OCCc1ccccc1",
    name: "2-phenylethan-1-ol",
    pubchem: "2-phenylethanol",
  },
  {
    smiles: "CC(=O)c1ccccc1",
    name: "1-phenylethan-1-one",
    pubchem: "1-phenylethanone",
  },
  {
    smiles: "OC(=O)Cc1ccccc1",
    name: "phenylacetic acid",
    pubchem: "2-phenylacetic acid",
  },

  // Halogen compounds
  { smiles: "CCl", name: "chloromethane" },
  { smiles: "ClCCl", name: "dichloromethane" },
  { smiles: "ClC(Cl)Cl", name: "trichloromethane", pubchem: "chloroform" },
  { smiles: "ClC(Cl)(Cl)Cl", name: "tetrachloromethane" },
  { smiles: "CCBr", name: "bromoethane" },
  { smiles: "CCI", name: "iodoethane" },
  { smiles: "ClCCCl", name: "1,2-dichloroethane" },
  { smiles: "CC(Cl)Cl", name: "1,1-dichloroethane" },
  { smiles: "CCC(C)Br", name: "2-bromobutane" },
  { smiles: "CC(F)CC", name: "2-fluorobutane" },
  { smiles: "CC(C)(C)Cl", name: "2-chloro-2-methylpropane" },
  { smiles: "FC(F)(F)C(Cl)Br", name: "2-bromo-2-chloro-1,1,1-trifluoroethane" },
  { smiles: "ClC=C", name: "chloroethene" },
  { smiles: "ClC=CCl", name: "1,2-dichloroethene" },
  { smiles: "BrCC(Cl)C", name: "1-bromo-2-chloropropane" },
  { smiles: "ClCC(Br)C", name: "2-bromo-1-chloropropane" },
  { smiles: "CC(Cl)CC(C)Br", name: "2-bromo-4-chloropentane" },

  // Alcohols
  { smiles: "CO", name: "methanol" },
  { smiles: "CCO", name: "ethanol" },
  { smiles: "CCCO", name: "propan-1-ol" },
  { smiles: "CC(C)O", name: "propan-2-ol" },
  { smiles: "CCCCO", name: "butan-1-ol" },
  { smiles: "CCC(C)O", name: "butan-2-ol" },
  { smiles: "CC(C)(C)O", name: "2-methylpropan-2-ol" },
  { smiles: "CC(C)CO", name: "2-methylpropan-1-ol" },
  { smiles: "CC(C)(C)CO", name: "2,2-dimethylpropan-1-ol" },
  { smiles: "CCC(CO)CC", name: "2-ethylbutan-1-ol" },
  { smiles: "CCCCC(CC)CO", name: "2-ethylhexan-1-ol" },
  { smiles: "OCCO", name: "ethane-1,2-diol" },
  { smiles: "OCC(O)CO", name: "propane-1,2,3-triol" },
  { smiles: "CC(O)CC(C)(C)O", name: "2-methylpentane-2,4-diol" },
  { smiles: "ClCCO", name: "2-chloroethan-1-ol", pubchem: "2-chloroethanol" },
  { smiles: "OC1CCCCC1", name: "cyclohexanol" },
  { smiles: "CC1CCCCC1O", name: "2-methylcyclohexan-1-ol" },
  { smiles: "OC1CCC(O)CC1", name: "cyclohexane-1,4-diol" },
  { smiles: "C=CCO", name: "prop-2-en-1-ol" },
  { smiles: "C#CCO", name: "prop-2-yn-1-ol" },
  { smiles: "CC(O)C=C", name: "but-3-en-2-ol" },

  // Ethers and sulfur compounds
  { smiles: "COC", name: "methoxymethane" },
  { smiles: "CCOC", name: "methoxyethane" },
  { smiles: "CCOCC", name: "ethoxyethane" },
  { smiles: "CCCOC", name: "1-methoxypropane" },
  { smiles: "CC(C)OC", name: "2-methoxypropane" },
  { smiles: "CCOC(C)C", name: "2-ethoxypropane" },
  { smiles: "CC(C)OC(C)C", name: "2-[(propan-2-yl)oxy]propane" },
  { smiles: "CCCCOC(C)(C)C", name: "1-[(2-methylpropan-2-yl)oxy]butane" },
  { smiles: "COCCO", name: "2-methoxyethan-1-ol", pubchem: "2-methoxyethanol" },
  { smiles: "CS", name: "methanethiol" },
  { smiles: "CCS", name: "ethanethiol" },
  { smiles: "CC(C)S", name: "propane-2-thiol" },
  { smiles: "CSC", name: "(methylsulfanyl)methane" },
  { smiles: "CCSC", name: "(methylsulfanyl)ethane" },
  {
    smiles: "OCCS",
    name: "2-sulfanylethan-1-ol",
    pubchem: "2-sulfanylethanol",
  },

  // Amines
  { smiles: "CN", name: "methanamine" },
  { smiles: "CCN", name: "ethanamine" },
  { smiles: "CCCN", name: "propan-1-amine" },
  { smiles: "CC(C)N", name: "propan-2-amine" },
  { smiles: "CNC", name: "N-methylmethanamine" },
  { smiles: "CN(C)C", name: "N,N-dimethylmethanamine" },
  { smiles: "CCNC", name: "N-methylethanamine" },
  { smiles: "CCN(C)CCC", name: "N-ethyl-N-methylpropan-1-amine" },
  { smiles: "NCCN", name: "ethane-1,2-diamine" },
  { smiles: "NC1CCCCC1", name: "cyclohexanamine" },
  { smiles: "C=CCCN", name: "but-3-en-1-amine" },
  { smiles: "NCCO", name: "2-aminoethan-1-ol", pubchem: "2-aminoethanol" },
  {
    smiles: "CN(C)CCO",
    name: "2-(dimethylamino)ethan-1-ol",
    pubchem: "2-(dimethylamino)ethanol",
  },

  // Aldehydes and ketones
  { smiles: "C=O", name: "formaldehyde" },
  { smiles: "CC=O", name: "acetaldehyde" },
  { smiles: "CCC=O", name: "propanal" },
  { smiles: "CCCC=O", name: "butanal" },
  { smiles: "CC(C)C=O", name: "2-methylpropanal" },
  { smiles: "O=CCC=O", name: "propanedial" },
  { smiles: "C=CC=O", name: "prop-2-enal" },
  { smiles: "O=CC1CCCCC1", name: "cyclohexanecarbaldehyde" },
  { smiles: "CC(C)=O", name: "propan-2-one" },
  { smiles: "CCC(C)=O", name: "butan-2-one" },
  { smiles: "CCC(=O)CC", name: "pentan-3-one" },
  { smiles: "CC(=O)CC(C)=O", name: "pentane-2,4-dione" },
  { smiles: "CC=CC(C)=O", name: "pent-3-en-2-one" },
  { smiles: "CC(=O)C=C", name: "but-3-en-2-one" },
  { smiles: "O=C1CCCCC1", name: "cyclohexanone" },
  { smiles: "CC1CCCCC1=O", name: "2-methylcyclohexan-1-one" },
  { smiles: "CC(=O)CO", name: "1-hydroxypropan-2-one" },
  { smiles: "ClCC(C)=O", name: "1-chloropropan-2-one" },
  { smiles: "CC(=O)CCC=O", name: "4-oxopentanal" },

  // Carboxylic acids
  { smiles: "OC=O", name: "formic acid" },
  { smiles: "CC(O)=O", name: "acetic acid" },
  { smiles: "CCC(O)=O", name: "propanoic acid" },
  { smiles: "CCCC(O)=O", name: "butanoic acid" },
  { smiles: "CC(C)C(O)=O", name: "2-methylpropanoic acid" },
  { smiles: "C=CC(=O)O", name: "prop-2-enoic acid" },
  { smiles: "CC=CC=CC(=O)O", name: "hexa-2,4-dienoic acid" },
  { smiles: "CCC(=C)C(O)=O", name: "2-methylidenebutanoic acid" },
  { smiles: "OC(=O)C(O)=O", name: "ethanedioic acid", pubchem: "oxalic acid" },
  { smiles: "OC(=O)CC(O)=O", name: "propanedioic acid" },
  { smiles: "OC(=O)CCC(O)=O", name: "butanedioic acid" },
  { smiles: "CC(O)C(O)=O", name: "2-hydroxypropanoic acid" },
  { smiles: "CC(N)C(O)=O", name: "2-aminopropanoic acid" },
  { smiles: "CC(=O)CC(O)=O", name: "3-oxobutanoic acid" },
  { smiles: "O=CCC(O)=O", name: "3-oxopropanoic acid" },
  {
    smiles: "ClCC(O)=O",
    name: "chloroacetic acid",
    pubchem: "2-chloroacetic acid",
  },
  {
    smiles: "ClC(Cl)(Cl)C(O)=O",
    name: "trichloroacetic acid",
    pubchem: "2,2,2-trichloroacetic acid",
  },
  {
    smiles: "OCC(O)=O",
    name: "hydroxyacetic acid",
    pubchem: "2-hydroxyacetic acid",
  },
  {
    smiles: "NCC(O)=O",
    name: "aminoacetic acid",
    pubchem: "2-aminoacetic acid",
  },
  {
    smiles: "N#CCC(O)=O",
    name: "cyanoacetic acid",
    pubchem: "2-cyanoacetic acid",
  },
  {
    smiles: "OC(=O)CC1CC1",
    name: "cyclopropylacetic acid",
    pubchem: "2-cyclopropylacetic acid",
  },
  { smiles: "OC(=O)C1CCCCC1", name: "cyclohexanecarboxylic acid" },

  // Nitriles
  { smiles: "C#N", name: "formonitrile" },
  { smiles: "CC#N", name: "acetonitrile" },
  { smiles: "CCC#N", name: "propanenitrile" },
  { smiles: "N#CCC#N", name: "propanedinitrile" },
  { smiles: "C=CC#N", name: "prop-2-enenitrile" },
  { smiles: "OCCC#N", name: "3-hydroxypropanenitrile" },
  { smiles: "N#CC1CCCCC1", name: "cyclohexanecarbonitrile" },

  // Substituents carrying one group: the attachment point breaks the
  // symmetry, so the group's locant is cited (P-14.3.4)
  { smiles: "ClCCC1CCCCC1", name: "(2-chloroethyl)cyclohexane" },
  { smiles: "CC(Cl)C1CCCCC1", name: "(1-chloroethyl)cyclohexane" },
  {
    smiles: "NC(Cc1ccc(O)cc1)C(=O)O",
    name: "2-amino-3-(4-hydroxyphenyl)propanoic acid",
  },
  {
    smiles: "NCCc1ccc(O)c(O)c1",
    name: "4-(2-aminoethyl)benzene-1,2-diol",
  },
  {
    smiles: "CC(C)Cc1ccc(C(C)C(=O)O)cc1",
    name: "2-[4-(2-methylpropyl)phenyl]propanoic acid",
  },
];

/** Structures outside the namer's scope: it should return null */
export const UNSUPPORTED_SMILES: string[] = [
  "C1CCOC1", // heteroatom ring
  "CC(=O)OC", // ester
  "CC(N)=O", // amide
  "CC(=O)Cl", // acyl halide
  "CC=N", // imine
  "COOC", // peroxide
  "c1ccc2ccccc2c1", // fused rings
  "c1ccc(cc1)-c1ccccc1", // ring assembly (biphenyl)
  "OC(=O)c1ccc(cc1)C(=O)c1ccccc1", // aroyl substituent (benzoyl)
  "CP(C)C", // phosphorus
  "O", // no carbon
  "C.C", // two molecules
];
