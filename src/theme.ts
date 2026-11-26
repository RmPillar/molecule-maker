import { ELEMENTS, type ElementSymbol } from "./core/elements";

/** A theme with "auto" settled */
export type ResolvedTheme = "light" | "dark";

/**
 * Atom colours that change in the dark theme: lighter carbon, and brighter
 * versions of the darker elements, so they read on the dark background.
 */
const DARK_ELEMENT_COLORS: Partial<Record<ElementSymbol, number>> = {
  C: 0x71717a,
  N: 0x3b82f6,
  O: 0xef4444,
  Cl: 0x22c55e,
  Br: 0xb91c1c,
  I: 0x9333ea,
};

export function elementColor(
  symbol: ElementSymbol,
  theme: ResolvedTheme,
): number {
  return theme === "dark"
    ? (DARK_ELEMENT_COLORS[symbol] ?? ELEMENTS[symbol].color)
    : ELEMENTS[symbol].color;
}

/** Colours of the 3D view (and the page behind it) for each theme */
export const SCENE_COLORS = {
  light: { background: 0xe7e5e4, bond: 0x9ca3af },
  dark: { background: 0x3a3a40, bond: 0xa1a1aa },
} as const satisfies Record<ResolvedTheme, unknown>;

/** How long colours take to change when the theme does */
export const THEME_FADE_SECONDS = 0.4;
