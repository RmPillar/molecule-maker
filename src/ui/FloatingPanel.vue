<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";

// A panel anchored near a screen point, flipped/clamped to stay on screen
const props = defineProps<{ x: number; y: number }>();

const OFFSET = 14;
const MARGIN = 12;

const panel = useTemplateRef<HTMLElement>("panel");
const position = ref({ left: props.x + OFFSET, top: props.y + OFFSET });

function place() {
  if (!panel.value) {
    return;
  }
  const { width, height } = panel.value.getBoundingClientRect();
  let left = props.x + OFFSET;
  let top = props.y + OFFSET;

  if (left + width > window.innerWidth - MARGIN) {
    left = props.x - OFFSET - width;
  }
  if (top + height > window.innerHeight - MARGIN) {
    top = window.innerHeight - MARGIN - height;
  }
  position.value = { left: Math.max(MARGIN, left), top: Math.max(MARGIN, top) };
}

// Content can change size (e.g. switching to the add panel)
const observer = new ResizeObserver(place);
onMounted(() => {
  place();
  observer.observe(panel.value!);
  window.addEventListener("resize", place);
});
onBeforeUnmount(() => {
  observer.disconnect();
  window.removeEventListener("resize", place);
});
watch(() => [props.x, props.y], place);
</script>

<template>
  <div
    ref="panel"
    class="fixed z-20 w-64 rounded-xl border border-white/10 bg-zinc-900/95 p-3 text-sm text-zinc-100 shadow-2xl shadow-black/50 backdrop-blur"
    :style="{ left: `${position.left}px`, top: `${position.top}px` }"
  >
    <slot />
  </div>
</template>
