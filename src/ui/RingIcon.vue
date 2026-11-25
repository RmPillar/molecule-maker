<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ size: number; aromatic?: boolean }>();

const points = computed(() =>
  Array.from({ length: props.size }, (_, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / props.size;
    return `${12 + 9 * Math.cos(angle)},${12 + 9 * Math.sin(angle)}`;
  }).join(" "),
);
</script>

<template>
  <svg viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true">
    <polygon
      :points="points"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linejoin="round"
    />
    <circle
      v-if="aromatic"
      cx="12"
      cy="12"
      r="4.5"
      fill="none"
      stroke="currentColor"
      stroke-width="1.4"
    />
  </svg>
</template>
