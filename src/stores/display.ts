import { defineStore } from "pinia";
import { ref } from "vue";

export type DisplayMode = "simple" | "realistic";

/** How the molecule is drawn; not part of undo history */
export const useDisplayStore = defineStore("display", () => {
  const mode = ref<DisplayMode>("simple");
  /** Progress of the realistic shape calculation */
  const status = ref<"ready" | "calculating" | "failed">("ready");

  function setMode(next: DisplayMode) {
    mode.value = next;
    if (next === "simple") {
      status.value = "ready";
    }
  }

  function toggle() {
    setMode(mode.value === "simple" ? "realistic" : "simple");
  }

  return { mode, status, setMode, toggle };
});
