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
  K: 0xd946ef,
  Mg: 0x14b8a6,
};

export function elementColor(
  symbol: ElementSymbol,
  theme: ResolvedTheme,
): number {
  return theme === "dark"
    ? (DARK_ELEMENT_COLORS[symbol] ?? ELEMENTS[symbol].color)
    : ELEMENTS[symbol].color;
}

/**
 * Colours of the 3D view (and the page behind it) for each theme. `line` is
 * the stick drawing's bonds and carbon labels, dark like ink on paper.
 */
export const SCENE_COLORS = {
  light: { background: 0xe7e5e4, bond: 0x9ca3af, line: 0x27272a },
  dark: { background: 0x3a3a40, bond: 0xa1a1aa, line: 0xe4e4e7 },
} as const satisfies Record<ResolvedTheme, unknown>;

/**
 * Charged atoms: blue for positive, red for negative. Badges use a strong
 * fill; outlines a deeper (light theme) or paler (dark theme) shade, so they
 * still stand out around a ball of the same hue (N⁺, O⁻).
 */
export const CHARGE_COLORS = {
  light: {
    positive: 0x2563eb,
    negative: 0xdc2626,
    positiveOutline: 0x1e3a8a,
    negativeOutline: 0x7f1d1d,
  },
  dark: {
    positive: 0x2563eb,
    negative: 0xdc2626,
    positiveOutline: 0x93c5fd,
    negativeOutline: 0xfca5a5,
  },
} as const satisfies Record<ResolvedTheme, unknown>;

/** How long colours take to change when the theme does */
export const THEME_FADE_SECONDS = 0.4;
