import type { ElementSymbol } from "../core/elements";
import { useDisplayStore } from "../stores/display";
import { elementColor } from "../theme";
import { cssColor, textOn } from "./colors";

/** CSS colours for an element's swatch in the current theme */
export function useElementColor() {
  const display = useDisplayStore();
  return (symbol: ElementSymbol) => {
    const hex = elementColor(symbol, display.resolvedTheme);
    return { background: cssColor(hex), color: textOn(hex) };
  };
}
