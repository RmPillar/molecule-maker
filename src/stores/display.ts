import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { ResolvedTheme } from "../theme";

/** "stick" is a flat skeletal drawing, like the info panel's */
export type DisplayMode = "simple" | "realistic" | "stick";
export const DISPLAY_MODES: readonly DisplayMode[] = [
  "simple",
  "realistic",
  "stick",
];
/** Which bonds are labelled with their length */
export type MeasureMode = "off" | "hover" | "all";
export const MEASURE_MODES: readonly MeasureMode[] = ["off", "hover", "all"];
/** "auto" follows the browser or system setting */
export type Theme = "light" | "dark" | "auto";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** How the molecule is laid out and drawn; not part of undo history */
export const useDisplayStore = defineStore("display", () => {
  const mode = ref<DisplayMode>("simple");
  /** Progress of the realistic shape calculation */
  const status = ref<"ready" | "calculating" | "failed">("ready");
  /** Whether the info panel shows its details, or just name and formula */
  const infoOpen = ref(true);
  const theme = ref<Theme>("auto");
  const measure = ref<MeasureMode>("off");
  const systemDark = ref(false);
  /** The theme actually shown, with "auto" settled */
  const resolvedTheme = computed<ResolvedTheme>(() =>
    theme.value === "auto"
      ? systemDark.value
        ? "dark"
        : "light"
      : theme.value,
  );
  if (typeof window !== "undefined" && "matchMedia" in window) {
    const query = window.matchMedia(DARK_QUERY);
    systemDark.value = query.matches;
    query.addEventListener("change", (event) => {
      systemDark.value = event.matches;
    });
  }
  /** Bumped to ask the 3D view to fit the molecule */
  const fitRequests = ref(0);

  function setMode(next: DisplayMode) {
    mode.value = next;
    // Only the realistic shape reports its progress
    if (next !== "realistic") {
      status.value = "ready";
    }
  }

  function toggle() {
    setMode(mode.value === "simple" ? "realistic" : "simple");
  }

  function setInfoOpen(open: boolean) {
    infoOpen.value = open;
  }

  function setTheme(next: Theme) {
    theme.value = next;
  }

  function setMeasure(next: MeasureMode) {
    measure.value = next;
  }

  function requestFit() {
    fitRequests.value++;
  }

  return {
    mode,
    status,
    infoOpen,
    theme,
    measure,
    systemDark,
    resolvedTheme,
    fitRequests,
    setMode,
    setTheme,
    setMeasure,
    toggle,
    setInfoOpen,
    requestFit,
  };
});
