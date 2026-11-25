import { onBeforeUnmount, shallowRef, watch, type Ref } from "vue";

/** An element's on-screen rectangle, kept current as it resizes, or null */
export function useElementRect(element: Ref<HTMLElement | null | undefined>) {
  const rect = shallowRef<DOMRect | null>(null);
  const measure = () => {
    rect.value = element.value?.getBoundingClientRect() ?? null;
  };
  const observer = new ResizeObserver(measure);

  watch(
    element,
    (current, previous) => {
      if (previous) {
        observer.unobserve(previous);
      }
      if (current) {
        observer.observe(current);
      }
      measure();
    },
    { immediate: true, flush: "post" },
  );
  window.addEventListener("resize", measure);
  onBeforeUnmount(() => {
    observer.disconnect();
    window.removeEventListener("resize", measure);
  });

  return rect;
}
