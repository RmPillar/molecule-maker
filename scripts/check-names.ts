/**
 * Compares the expected names in the naming fixtures with PubChem's IUPAC
 * names. Run occasionally when fixtures change (needs network):
 *
 *   npm run check-names
 *
 * Differences in enclosing marks are ignored, since PubChem's names omit
 * most of them. Anything else is listed for review; genuine disagreements
 * (PubChem uses trivial names like "toluene", or older conventions) are
 * recorded as `pubchem` in the fixture.
 */
import { NAME_FIXTURES } from "../tests/core/naming/fixtures.ts";

const API = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles";
// PubChem allows 5 requests per second
const DELAY_MS = 250;

const normalise = (name: string) =>
  name.toLowerCase().replace(/[()[\]{}]/g, "");

async function pubchemName(smiles: string): Promise<string | null> {
  const url = `${API}/${encodeURIComponent(smiles)}/property/IUPACName/JSON`;
  const response = await fetch(url);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`${response.status} for ${smiles}`);
  }
  const data = (await response.json()) as {
    PropertyTable: { Properties: { IUPACName?: string }[] };
  };
  return data.PropertyTable.Properties[0]?.IUPACName ?? null;
}

let agree = 0;
const differences: string[] = [];
const missing: string[] = [];

for (const fixture of NAME_FIXTURES) {
  const name = await pubchemName(fixture.smiles);
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));

  if (name === null) {
    missing.push(fixture.smiles);
  } else if (normalise(name) === normalise(fixture.name)) {
    agree++;
  } else {
    const recorded = fixture.pubchem === name ? " (recorded)" : "";
    differences.push(
      `${fixture.smiles.padEnd(32)} ours: ${fixture.name.padEnd(40)} PubChem: ${name}${recorded}`,
    );
  }
}

console.log(`${agree}/${NAME_FIXTURES.length} agree with PubChem`);
if (differences.length > 0) {
  console.log(
    `\nDifferences (${differences.length}):\n${differences.join("\n")}`,
  );
}
if (missing.length > 0) {
  console.log(`\nNot in PubChem: ${missing.join(", ")}`);
}
