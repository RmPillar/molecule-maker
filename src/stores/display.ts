import { defineStore } from "pinia";
import { ref } from "vue";

export type DisplayMode = "simple" | "realistic";

/** How the molecule is laid out and drawn; not part of undo history */
export const useDisplayStore = defineStore("display", () => {
  const mode = ref<DisplayMode>("simple");
  /** Progress of the realistic shape calculation */
  const status = ref<"ready" | "calculating" | "failed">("ready");
  /** Whether the info panel shows its details, or just name and formula */
  const infoOpen = ref(true);
  /** Bumped to ask the 3D view to fit the molecule */
  const fitRequests = ref(0);

  function setMode(next: DisplayMode) {
    mode.value = next;
    if (next === "simple") {
      status.value = "ready";
    }
  }

  function toggle() {
    setMode(mode.value === "simple" ? "realistic" : "simple");
  }

  function setInfoOpen(open: boolean) {
    infoOpen.value = open;
  }

  function requestFit() {
    fitRequests.value++;
  }

  return {
    mode,
    status,
    infoOpen,
    fitRequests,
    setMode,
    toggle,
    setInfoOpen,
    requestFit,
  };
});
