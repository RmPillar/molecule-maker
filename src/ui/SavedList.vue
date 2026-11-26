<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import type { SavedMolecule } from "../persistence";
import { useSavedStore } from "../stores/saved";

const emit = defineEmits<{ pick: [saved: SavedMolecule] }>();
const saved = useSavedStore();

/** How long "Remove?" waits for the second click */
const CONFIRM_MS = 3000;

// Removing takes two clicks, since it can't be undone
const confirming = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

function remove(id: string) {
  clearTimeout(timer);
  if (confirming.value === id) {
    confirming.value = null;
    saved.remove(id);
    return;
  }
  confirming.value = id;
  timer = setTimeout(() => (confirming.value = null), CONFIRM_MS);
}
onBeforeUnmount(() => clearTimeout(timer));

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
</script>

<template>
  <ul
    class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3"
    data-testid="saved-list"
  >
    <li v-for="entry in saved.molecules" :key="entry.id" class="relative">
      <button
        type="button"
        class="flex h-full w-full flex-col items-start rounded-lg bg-white/5 py-2 pr-9 pl-3 text-left ring-1 ring-white/10 transition hover:bg-white/10 hover:ring-white/20"
        :data-saved="entry.name"
        @click="emit('pick', entry)"
      >
        <span class="font-medium wrap-break-word">{{ entry.name }}</span>
        <span class="text-xs text-zinc-400">
          <template v-if="entry.name !== entry.formula"
            >{{ entry.formula }} ·
          </template>
          {{ dateFormat.format(entry.savedAt) }}
        </span>
      </button>
      <button
        type="button"
        class="absolute top-1.5 right-1.5 rounded-md p-1 text-xs transition"
        :class="
          confirming === entry.id
            ? 'bg-red-500/20 px-2 text-red-200'
            : 'text-zinc-500 hover:bg-white/10 hover:text-zinc-200'
        "
        :aria-label="
          confirming === entry.id
            ? `Click again to remove ${entry.name}`
            : `Remove ${entry.name}`
        "
        @click="remove(entry.id)"
      >
        <template v-if="confirming === entry.id">Remove?</template>
        <svg
          v-else
          viewBox="0 0 20 20"
          class="h-4 w-4"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M5.3 5.3a1 1 0 0 1 1.4 0L10 8.6l3.3-3.3a1 1 0 1 1 1.4 1.4L11.4 10l3.3 3.3a1 1 0 0 1-1.4 1.4L10 11.4l-3.3 3.3a1 1 0 0 1-1.4-1.4L8.6 10 5.3 6.7a1 1 0 0 1 0-1.4z"
          />
        </svg>
      </button>
    </li>
  </ul>
</template>
