<script setup lang="ts">
import { elementOptions } from "../core/menus";
import { useInteractionStore } from "../stores/interaction";
import { useLibraryStore } from "../stores/library";
import ElementGrid from "./ElementGrid.vue";
import LibraryList from "./LibraryList.vue";

const interaction = useInteractionStore();
const library = useLibraryStore();
const options = elementOptions();
</script>

<template>
  <div
    class="fixed inset-0 z-10 flex items-center justify-center overflow-y-auto p-4 pt-16"
  >
    <div
      class="w-full max-w-3xl rounded-2xl border border-white/10 bg-zinc-900/90 p-6 text-zinc-100 shadow-2xl shadow-black/50 backdrop-blur"
      data-testid="start-screen"
    >
      <h2 class="text-xl font-semibold">Build a molecule</h2>
      <p class="mt-1 text-sm text-zinc-400">
        Click atoms to add to them, click bonds to make them double or triple.
      </p>

      <h3 class="mt-5 mb-2 text-sm font-medium text-zinc-300">
        Start with an atom
      </h3>
      <div class="max-w-xs">
        <ElementGrid :options="options" @pick="interaction.start" />
      </div>

      <h3 class="mt-6 mb-2 text-sm font-medium text-zinc-300">
        Or start from a molecule
      </h3>
      <LibraryList :loading-id="library.loadingId" @pick="library.pick" />
    </div>
  </div>
</template>
