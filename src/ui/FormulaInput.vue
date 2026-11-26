<script setup lang="ts">
import { ref, watch } from "vue";
import { useLibraryStore } from "../stores/library";

const props = defineProps<{
  /** Text to start with, e.g. a search that found nothing */
  initial?: string;
}>();

const library = useLibraryStore();
const text = ref(props.initial ?? "");
watch(
  () => props.initial,
  (initial) => (text.value = initial ?? ""),
);

async function submit() {
  if (await library.build(text.value)) {
    text.value = "";
  }
}
</script>

<template>
  <!-- A formula (condensed like CH3CH2OH, or molecular like C3H8) or a name -->
  <form class="flex gap-2" data-testid="formula-form" @submit.prevent="submit">
    <input
      v-model="text"
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      placeholder="e.g. CH3CH2OH, (CH3)2CO, C3H8 or aspirin"
      aria-label="Formula or name"
      class="block min-w-0 flex-1 rounded-lg bg-white/5 px-3 py-2 font-mono text-sm text-zinc-100 ring-1 ring-white/15 outline-none placeholder:font-sans placeholder:text-zinc-500 focus:ring-2 focus:ring-sky-400"
      data-testid="formula-input"
    />
    <button
      type="submit"
      class="rounded-lg bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 transition enabled:hover:bg-zinc-200 disabled:opacity-40"
      :disabled="library.building || text.trim() === ''"
      data-testid="formula-build"
    >
      {{ library.building ? "Building…" : "Build" }}
    </button>
  </form>
</template>
