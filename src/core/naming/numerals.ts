import { Unsupported } from "./errors";

const SIMPLE_STEMS = [
  "",
  "meth",
  "eth",
  "prop",
  "but",
  "pent",
  "hex",
  "hept",
  "oct",
  "non",
  "dec",
  "undec",
  "dodec",
];
const UNITS = [
  "",
  "hen",
  "do",
  "tri",
  "tetra",
  "penta",
  "hexa",
  "hepta",
  "octa",
  "nona",
];
const TENS: Record<number, string> = {
  1: "dec",
  2: "icos",
  3: "triacont",
  4: "tetracont",
};

/** Chain stem for `n` carbons: 1 → "meth", 4 → "but", 22 → "docos" */
export function stem(n: number): string {
  if (n >= 1 && n <= 12) {
    return SIMPLE_STEMS[n]!;
  }
  if (n === 20) {
    return "icos";
  }
  const tens = Math.floor(n / 10);
  const units = UNITS[n % 10]!;
  const tensStem = TENS[tens];
  if (!tensStem || n >= 50) {
    throw new Unsupported(`No stem for a ${n}-carbon chain`);
  }
  // "icos" loses its "i" after a vowel: docos, tricos, but henicos
  if (tens === 2 && /[aeiou]$/.test(units)) {
    return units + "cos";
  }
  return units + tensStem;
}

const MULTIPLIERS = [
  "",
  "",
  "di",
  "tri",
  "tetra",
  "penta",
  "hexa",
  "hepta",
  "octa",
  "nona",
  "deca",
  "undeca",
  "dodeca",
];

/** Multiplying prefix for simple names: 2 → "di" */
export function multiplier(n: number): string {
  const prefix = MULTIPLIERS[n];
  if (prefix === undefined) {
    throw new Unsupported(`No multiplier for ${n}`);
  }
  return prefix;
}

const COMPLEX_MULTIPLIERS = [
  "",
  "",
  "bis",
  "tris",
  "tetrakis",
  "pentakis",
  "hexakis",
];

/** Multiplying prefix for compound substituent names: 2 → "bis" */
export function complexMultiplier(n: number): string {
  const prefix = COMPLEX_MULTIPLIERS[n];
  if (prefix === undefined) {
    throw new Unsupported(`No multiplier for ${n}`);
  }
  return prefix;
}
