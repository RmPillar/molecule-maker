/** localStorage, or null where it's unavailable (private mode, blocked, tests) */
export function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
