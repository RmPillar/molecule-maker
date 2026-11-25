export const cssColor = (hex: number) =>
  `#${hex.toString(16).padStart(6, "0")}`;

/** Dark text on light swatches (H, F, S…), light text on dark ones */
export function textOn(hex: number): string {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#18181b" : "#fafafa";
}
