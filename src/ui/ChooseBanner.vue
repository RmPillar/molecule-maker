<script setup lang="ts">
import { useInteractionStore } from "../stores/interaction";

defineProps<{ pieces: number }>();
const interaction = useInteractionStore();
</script>

<template>
  <div
    class="fixed top-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 rounded-xl border border-white/10 bg-zinc-900/95 py-2 pr-2 pl-4 text-sm text-zinc-100 shadow-2xl shadow-black/50 backdrop-blur"
    role="status"
    data-testid="choose-banner"
  >
    <span>
      Removing this atom splits the molecule into {{ pieces }} pieces. Click the
      one to keep.
    </span>
    <button
      type="button"
      class="rounded-lg px-3 py-1.5 text-zinc-300 hover:bg-white/10 hover:text-zinc-100"
      @click="interaction.cancel()"
    >
      Cancel <kbd class="ml-1 text-xs text-zinc-500">Esc</kbd>
    </button>
  </div>
</template>
