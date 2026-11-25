<script setup lang="ts">
import { elementOptions } from "../core/menus";
import { useInteractionStore } from "../stores/interaction";
import ElementGrid from "./ElementGrid.vue";

const interaction = useInteractionStore();
const options = elementOptions();
</script>

<template>
  <div class="fixed inset-0 z-10 flex items-center justify-center p-4">
    <div
      class="w-72 rounded-2xl border border-white/10 bg-zinc-900/90 p-5 text-center text-zinc-100 shadow-2xl shadow-black/50 backdrop-blur"
      data-testid="empty-state"
    >
      <h2 class="font-medium">Start a new molecule</h2>
      <p class="mt-1 mb-4 text-sm text-zinc-400">Pick the first atom</p>
      <ElementGrid :options="options" @pick="interaction.start" />
    </div>
  </div>
</template>
