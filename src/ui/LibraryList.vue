<script setup lang="ts">
import { LIBRARY, type LibraryEntry } from "../library";

defineProps<{ loadingId: string | null }>();
const emit = defineEmits<{ pick: [entry: LibraryEntry] }>();
</script>

<template>
  <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
    <li v-for="entry in LIBRARY" :key="entry.id">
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
</template>
