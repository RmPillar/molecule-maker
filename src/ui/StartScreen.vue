<script setup lang="ts">
import { elementOptions } from "../core/menus";
import { useInteractionStore } from "../stores/interaction";
import { useLibraryStore } from "../stores/library";
import { useSavedStore } from "../stores/saved";
import ElementGrid from "./ElementGrid.vue";
import FormulaInput from "./FormulaInput.vue";
import LibraryList from "./LibraryList.vue";
import SavedList from "./SavedList.vue";

const interaction = useInteractionStore();
const library = useLibraryStore();
const saved = useSavedStore();
const options = elementOptions();
</script>

<template>
  <!-- Fills the space below the toolbar (App sets the top); centred with the
       same gap above and below, and never taller: the panel scrolls inside -->
  <div
    class="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex items-center justify-center p-4"
  >
    <div
      class="pointer-events-auto max-h-full w-full max-w-3xl overflow-y-auto overscroll-contain panel-border rounded-2xl bg-zinc-900 p-6 text-zinc-100"
      data-testid="start-screen"
    >
      <h2 class="text-xl font-semibold">Build a molecule</h2>
      <p class="mt-1 text-sm text-zinc-400">
        Click atoms to add to them, click bonds to make them double or triple.
      </p>

      <h3 class="mt-5 mb-2 text-sm font-medium text-zinc-300">
        Start with an atom
      </h3>
      <ElementGrid :options="options" row @pick="interaction.start" />

      <h3 class="mt-6 text-sm font-medium text-zinc-300">
        Or type a formula or name
      </h3>
      <p class="mb-2 text-xs text-zinc-500">
        Write it out (CH3CH2OH) for that exact structure. A molecular formula
        (C2H6O) gives the best-known compound with it.
      </p>
      <div class="max-w-md">
        <FormulaInput />
      </div>

      <template v-if="saved.molecules.length > 0">
        <h3 class="mt-6 mb-2 text-sm font-medium text-zinc-300">
          Or open one of my molecules
        </h3>
        <SavedList @pick="library.pickSaved" />
      </template>

      <h3 class="mt-6 mb-2 text-sm font-medium text-zinc-300">
        Or start from a known molecule
      </h3>
      <LibraryList :loading-id="library.loadingId" @pick="library.pick" />
    </div>
  </div>
</template>
