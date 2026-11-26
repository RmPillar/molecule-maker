<script setup lang="ts">
import { ref, useTemplateRef } from "vue";

defineOptions({ inheritAttrs: false });
defineProps<{
  /** Accessible name, also shown in the tooltip */
  label: string;
  /** Longer tooltip text, when the label alone isn't enough */
  hint?: string;
  shortcut?: string;
  disabled?: boolean;
  /** Hide the tooltip (while this button's own popup is open) */
  quiet?: boolean;
}>();
defineEmits<{ click: [event: MouseEvent] }>();

/** Closest a tooltip comes to the edge of the screen */
const SCREEN_MARGIN = 8;

// Centred on the button where there's room, nudged inwards near an edge
const tooltip = useTemplateRef<HTMLElement>("tooltip");
const nudge = ref(0);

function placeTooltip() {
  if (!tooltip.value) {
    return;
  }
  const rect = tooltip.value.getBoundingClientRect();
  const left = rect.left - nudge.value;
  const right = rect.right - nudge.value;
  const maxRight = document.documentElement.clientWidth - SCREEN_MARGIN;
  nudge.value =
    Math.max(0, SCREEN_MARGIN - left) - Math.max(0, right - maxRight);
}
</script>

<template>
  <!-- The wrapper spans the toolbar's inner height, so the tooltip can line
       up with the toolbar's edge rather than the button's -->
  <div
    class="group relative flex items-center"
    @pointerenter="placeTooltip"
    @focusin="placeTooltip"
  >
    <button
      type="button"
      class="flex h-9 w-9 items-center sm:h-10 sm:w-10 justify-center rounded-full text-zinc-300 transition enabled:hover:bg-white/10 enabled:hover:text-zinc-50 disabled:opacity-30"
      :disabled="disabled"
      :aria-label="label"
      v-bind="$attrs"
      @click="$emit('click', $event)"
    >
      <slot />
    </button>
    <span
      v-if="!quiet"
      ref="tooltip"
      :style="{ marginLeft: `${nudge}px` }"
      class="tooltip pointer-events-none invisible absolute left-1/2 -translate-x-1/2 -translate-y-1 panel-border rounded-lg bg-zinc-900 px-2.5 py-1.5 text-sm whitespace-nowrap text-zinc-100 opacity-0 transition duration-150 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-has-focus-visible:visible group-has-focus-visible:translate-y-0 group-has-focus-visible:opacity-100"
      aria-hidden="true"
      data-testid="tooltip"
    >
      {{ hint ?? label }}
      <kbd v-if="shortcut" class="ml-1.5 font-sans text-xs text-zinc-500">{{
        shortcut
      }}</kbd>
    </span>
    <slot name="popup" />
  </div>
</template>

<style scoped>
/* Clear of the toolbar's padding and border, plus a small gap */
.tooltip {
  top: calc(100% + var(--menu-padding) + var(--panel-border-width) + 0.5rem);
}
</style>
