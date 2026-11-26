<script setup lang="ts">
import type { StructureDiagram } from "../chem/chemistry";

/**
 * A 2D structure drawing from the chemistry worker, scaled up from its
 * natural size but never past its box, keeping its proportions. Lines and
 * carbon labels use the surrounding text colour.
 */
withDefaults(defineProps<{ diagram: StructureDiagram; scale?: number }>(), {
  scale: 1,
});
</script>

<template>
  <!-- Safe: OpenChemLib draws this from our own atoms and bonds; no
       user-written text goes into it -->
  <!-- eslint-disable vue/no-v-html -->
  <div
    class="drawing max-h-full max-w-full"
    :style="{
      width: `${diagram.width * scale}px`,
      aspectRatio: `${diagram.width} / ${diagram.height}`,
    }"
    v-html="diagram.svg"
  />
  <!-- eslint-enable vue/no-v-html -->
</template>

<style scoped>
.drawing :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
