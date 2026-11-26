import { parseMoleculeFile, type ParseResult } from "../core/serialise";

/** Shows the browser's file picker for a saved molecule */
export function pickMoleculeFile(onFile: (file: File) => void) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) {
      onFile(file);
    }
  });
  input.click();
}

export async function readMoleculeFile(file: File): Promise<ParseResult> {
  return parseMoleculeFile(await file.text());
}
