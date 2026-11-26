import { onBeforeUnmount, ref, watch, type Ref } from "vue";

/**
 * Open state for a toolbar pop-up that closes on Escape or a click outside
 * `root`.
 */
export function usePopup(root: Ref<HTMLElement | null | undefined>) {
  const open = ref(false);

  function onPointerDown(event: PointerEvent) {
    if (!root.value?.contains(event.target as Node)) {
      open.value = false;
    }
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      open.value = false;
    }
  }
  watch(open, (isOpen) => {
    if (isOpen) {
      document.addEventListener("pointerdown", onPointerDown, true);
      document.addEventListener("keydown", onKeyDown);
    } else {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    }
  });
  onBeforeUnmount(() => (open.value = false));

  return open;
}
