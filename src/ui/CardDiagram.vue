<script setup lang="ts">
import StructureDrawing from "./StructureDrawing.vue";
import { useDiagram, type DiagramSource } from "./useDiagram";

/** The drawing at the top of a library card; keeps its space while loading */
const props = defineProps<{ source: DiagramSource }>();

/** A little larger than natural, so small molecules aren't specks */
const CARD_SCALE = 1.3;
const diagram = useDiagram(() => props.source);
</script>

<template>
  <span
    class="flex h-20 w-full items-center justify-center p-1 text-zinc-200"
    aria-hidden="true"
    data-testid="card-diagram"
  >
    <StructureDrawing v-if="diagram" :diagram="diagram" :scale="CARD_SCALE" />
  </span>
</template>
