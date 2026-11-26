/** Lower case without accents, so "e" finds "é" */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Whether a name contains the search text (an empty search matches all) */
export function matchesName(name: string, query: string): boolean {
  const wanted = fold(query.trim());
  return wanted === "" || fold(name).includes(wanted);
}
