<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import type { SavedMolecule } from "../persistence";
import { useSavedStore } from "../stores/saved";
import CardDiagram from "./CardDiagram.vue";
import { matchesName } from "./search";

const props = withDefaults(defineProps<{ query?: string }>(), { query: "" });
const emit = defineEmits<{ pick: [saved: SavedMolecule] }>();
const saved = useSavedStore();
const shown = computed(() =>
  saved.molecules.filter((entry) => matchesName(entry.name, props.query)),
);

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
    <li v-for="entry in shown" :key="entry.id" class="relative">
      <button
        type="button"
        class="flex h-full w-full flex-col items-start rounded-lg bg-white/5 py-2 pr-16 pl-3 text-left ring-1 ring-white/10 transition hover:bg-white/10 hover:ring-white/20"
        :data-saved="entry.name"
        @click="emit('pick', entry)"
      >
        <CardDiagram :source="{ molecule: entry.molecule }" class="mb-1" />
        <span class="font-medium wrap-break-word">{{ entry.name }}</span>
        <span
          v-if="entry.description"
          class="line-clamp-2 text-xs text-zinc-300"
          :title="entry.description"
          data-testid="saved-description"
          >{{ entry.description }}</span
        >
        <span class="mt-0.5 text-xs text-zinc-500">
          <template v-if="entry.name !== entry.formula"
            >{{ entry.formula }} ·
          </template>
          {{ dateFormat.format(entry.savedAt) }}
        </span>
      </button>
      <div class="absolute top-1.5 right-1.5 flex items-center gap-0.5">
        <button
          v-if="confirming !== entry.id"
          type="button"
          class="rounded-md p-1 text-zinc-500 transition hover:bg-white/10 hover:text-zinc-200"
          :aria-label="`Edit ${entry.name}`"
          @click="saved.startEditing(entry.id)"
        >
          <!-- Pencil -->
          <svg
            viewBox="0 0 20 20"
            class="h-4 w-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m12.5 4.5 3 3L7 16H4v-3z" />
          </svg>
        </button>
        <button
          type="button"
          class="rounded-md p-1 text-xs transition"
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
      </div>
    </li>
  </ul>
</template>
