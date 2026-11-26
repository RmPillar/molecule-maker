<script setup lang="ts">
import { LIBRARY, LIBRARY_GROUPS, type LibraryEntry } from "../library";

defineProps<{ loadingId: string | null }>();
const emit = defineEmits<{ pick: [entry: LibraryEntry] }>();

const sections = LIBRARY_GROUPS.map((group) => ({
  ...group,
  entries: LIBRARY.filter((entry) => entry.group === group.id),
}));
</script>

<template>
  <section
    v-for="section in sections"
    :key="section.id"
    class="not-first:mt-4"
    :data-library-group="section.id"
  >
    <h4
      class="mb-1.5 text-xs font-medium tracking-wide text-zinc-500 uppercase"
    >
      {{ section.title }}
    </h4>
    <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
      <li v-for="entry in section.entries" :key="entry.id">
        <button
          type="button"
          class="flex h-full w-full flex-col items-start rounded-lg bg-white/5 px-3 py-2 text-left ring-1 ring-white/10 transition hover:bg-white/10 hover:ring-white/20 disabled:opacity-60"
          :disabled="loadingId !== null"
          :data-library="entry.id"
          @click="emit('pick', entry)"
        >
          <span
            class="flex w-full items-center justify-between gap-2 font-medium"
          >
            {{ entry.title }}
            <span
              v-if="loadingId === entry.id"
              class="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-zinc-600 border-t-zinc-200"
              aria-label="Loading"
            />
          </span>
          <span class="text-xs text-zinc-400">{{ entry.blurb }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>
