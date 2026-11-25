/** One piece of a parent name: "ane", "-1,3-diene", "-2-ol", "oic acid"… */
export interface Segment {
  /** Comma-separated locants, or undefined when they are omitted */
  readonly locants?: string;
  readonly text: string;
}

/**
 * Joins a stem and its segments, eliding a final "e" before a vowel
 * (propane + ol → propan-1-ol, ene + yne → en-4-yne).
 */
export function joinSegments(
  stem: string,
  segments: readonly Segment[],
): string {
  let out = stem;
  for (const { locants, text } of segments) {
    if (out.endsWith("e") && /^[aeiouy]/.test(text)) {
      out = out.slice(0, -1);
    }
    out += locants === undefined ? text : `-${locants}-${text}`;
  }
  return out;
}

/** Wraps a compound prefix in the next level of enclosing marks: ( ) → [ ] → { } */
export function enclose(name: string): string {
  if (name.includes("[")) {
    return `{${name}}`;
  }
  if (name.includes("(")) {
    return `[${name}]`;
  }
  return `(${name})`;
}

/** Key for alphanumerical ordering: letters only, ignoring locants and marks */
export function alphaKey(name: string): string {
  return name.replace(/[^a-z]/gi, "").toLowerCase();
}

/** "N" locants first, then numbers in ascending order */
export function formatLocants(locants: readonly (number | "N")[]): string {
  return [...locants]
    .sort((a, b) => (a === "N" ? -1 : b === "N" ? 1 : a - b))
    .join(",");
}
