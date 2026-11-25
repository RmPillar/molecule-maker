import { defineStore } from "pinia";
import { ref } from "vue";

export interface Toast {
  readonly id: number;
  readonly message: string;
  readonly kind: "info" | "error";
}

const DURATION_MS = { info: 3000, error: 6000 };

/** A single short-lived message at the bottom of the screen */
export const useToastStore = defineStore("toast", () => {
  const toast = ref<Toast | null>(null);
  let nextId = 1;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function show(message: string, kind: Toast["kind"] = "info") {
    clearTimeout(timer);
    toast.value = { id: nextId++, message, kind };
    timer = setTimeout(dismiss, DURATION_MS[kind]);
  }

  function dismiss() {
    clearTimeout(timer);
    toast.value = null;
  }

  return { toast, show, dismiss };
});
