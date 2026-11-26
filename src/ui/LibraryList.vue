<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { LIBRARY, LIBRARY_GROUPS, type LibraryEntry } from "../library";
import CardDiagram from "./CardDiagram.vue";
import { matchesName } from "./search";

const props = withDefaults(
  defineProps<{ loadingId: string | null; query?: string }>(),
  { query: "" },
);
const emit = defineEmits<{ pick: [entry: LibraryEntry] }>();

// Sections with nothing matching the search are left out
const sections = computed(() =>
  LIBRARY_GROUPS.map((group) => ({
    ...group,
    entries: LIBRARY.filter(
      (entry) =>
        entry.group === group.id && matchesName(entry.title, props.query),
    ),
  })).filter((section) => section.entries.length > 0),
);

// Each section is an accordion; everyday molecules start open. While
// searching, every section with a match is shown open, and clearing the
// search goes back to the ones the user had open.
const opened = ref(new Set<string>(["everyday"]));
const searching = computed(() => props.query.trim() !== "");
const isOpen = (id: string) => searching.value || opened.value.has(id);

function toggle(id: string) {
  const next = new Set(opened.value);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  opened.value = next;
}

const idPrefix = useId();
</script>

<template>
  <section
    v-for="section in sections"
    :key="section.id"
    class="border-t border-white/10 first:border-t-0"
    :data-library-group="section.id"
  >
    <h4>
      <button
        type="button"
        class="flex w-full items-center gap-2 py-2.5 text-left text-xs font-medium tracking-wide text-zinc-400 uppercase transition hover:text-zinc-100"
        :aria-expanded="isOpen(section.id)"
        :aria-controls="`${idPrefix}-${section.id}`"
        :disabled="searching"
        @click="toggle(section.id)"
      >
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4 shrink-0 transition-transform duration-300"
          :class="{ '-rotate-90': !isOpen(section.id) }"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m5 8 5 5 5-5" />
        </svg>
        <span class="flex-1">{{ section.title }}</span>
        <span
          class="rounded-full bg-white/10 px-1.5 text-[11px] text-zinc-400 tabular-nums normal-case"
          :aria-label="`${section.entries.length} molecules`"
          >{{ section.entries.length }}</span
        >
      </button>
    </h4>
    <!-- Animates its height between 0 and the content's, via grid rows.
         Visibility is transitioned too, so closing content stays visible
         while it shrinks, then is properly hidden. -->
    <div
      :id="`${idPrefix}-${section.id}`"
      class="grid transition-[grid-template-rows,visibility] duration-300 ease-out"
      :class="
        isOpen(section.id)
          ? 'visible grid-rows-[1fr]'
          : 'invisible grid-rows-[0fr]'
      "
      :inert="!isOpen(section.id)"
      data-testid="library-section-content"
    >
      <!-- A pixel of padding keeps the cards' outlines from being clipped -->
      <div class="min-h-0 overflow-hidden p-px">
        <ul class="grid grid-cols-1 gap-2 pb-3 sm:grid-cols-2 md:grid-cols-3">
          <li v-for="entry in section.entries" :key="entry.id">
            <button
              type="button"
              class="flex h-full w-full flex-col items-start rounded-lg bg-white/5 px-3 py-2 text-left ring-1 ring-white/10 transition hover:bg-white/10 hover:ring-white/20 disabled:opacity-60"
              :disabled="loadingId !== null"
              :data-library="entry.id"
              @click="emit('pick', entry)"
            >
              <CardDiagram :source="{ smiles: entry.smiles }" class="mb-1" />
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
      </div>
    </div>
  </section>
</template>
