import { onBeforeUnmount, shallowRef, watch, type Ref } from "vue";

export interface Rect {
  readonly top: number;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

/**
 * A fixed-position element's layout rectangle, kept current as it resizes,
 * or null. Uses layout offsets rather than getBoundingClientRect so enter
 * animations (scale, slide) don't skew the measurement.
 */
export function useElementRect(element: Ref<HTMLElement | null | undefined>) {
  const rect = shallowRef<Rect | null>(null);
  const measure = () => {
    const el = element.value;
    rect.value = el
      ? {
          top: el.offsetTop,
          left: el.offsetLeft,
          right: el.offsetLeft + el.offsetWidth,
          bottom: el.offsetTop + el.offsetHeight,
          width: el.offsetWidth,
          height: el.offsetHeight,
        }
      : null;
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
