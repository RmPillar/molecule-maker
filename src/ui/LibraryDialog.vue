<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { ELEMENTS } from "../core/elements";
import { getAtom } from "../core/molecule";
import { LIBRARY } from "../library";
import { useLibraryStore } from "../stores/library";
import { useMoleculeStore } from "../stores/molecule";
import { useSavedStore } from "../stores/saved";
import FormulaInput from "./FormulaInput.vue";
import LibraryList from "./LibraryList.vue";
import SavedList from "./SavedList.vue";
import SeparateAtomPicker from "./SeparateAtomPicker.vue";
import { matchesName } from "./search";

const library = useLibraryStore();
const saved = useSavedStore();
const molecule = useMoleculeStore();

const title = computed(() => {
  const purpose = library.purpose;
  if (purpose.kind !== "attach") {
    return "Open a molecule";
  }
  const { element } = getAtom(molecule.molecule, purpose.atomId);
  return `Attach a molecule to ${ELEMENTS[element].name.toLowerCase()}`;
});
const dialog = useTemplateRef<HTMLElement>("dialog");
const searchInput = useTemplateRef<HTMLInputElement>("searchInput");

// Search by name across My molecules and the starters
const query = ref("");
const savedMatches = computed(
  () =>
    saved.molecules.filter((entry) => matchesName(entry.name, query.value))
      .length,
);
const starterMatches = computed(
  () => LIBRARY.filter((entry) => matchesName(entry.title, query.value)).length,
);
const searching = computed(() => query.value.trim() !== "");

function onKeyDown(event: KeyboardEvent) {
  // The save dialog, when open on top, handles its own Escape
  if (event.key !== "Escape" || saved.editor) {
    return;
  }
  event.stopPropagation();
  // Escape clears a search first, then closes
  if (query.value) {
    query.value = "";
  } else {
    library.close();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeyDown, true);
  // Ready to type a name straight away
  (searchInput.value ?? dialog.value)?.focus();
});
onBeforeUnmount(() => window.removeEventListener("keydown", onKeyDown, true));
</script>

<template>
  <div
    class="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    @click.self="library.close()"
  >
    <div
      ref="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-title"
      tabindex="-1"
      class="max-h-[85vh] w-full max-w-3xl panel-border overflow-y-auto rounded-2xl bg-zinc-900 p-5 text-zinc-100 outline-none"
      data-testid="library-dialog"
    >
      <header class="mb-4 flex items-center gap-3">
        <h2 id="library-title" class="flex-1 text-lg font-semibold">
          {{ title }}
        </h2>
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-zinc-200 ring-1 ring-white/15 transition hover:bg-white/10"
          @click="library.pickFile()"
        >
          <!-- Folder -->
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
            <path
              d="M2.5 6V15a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V8a1.5 1.5 0 0 0-1.5-1.5H10L8 4H4a1.5 1.5 0 0 0-1.5 1.5z"
            />
          </svg>
          Open a file…
        </button>
        <button
          type="button"
          class="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
          aria-label="Close"
          @click="library.close()"
        >
          <svg
            viewBox="0 0 20 20"
            class="h-5 w-5"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M5.3 5.3a1 1 0 0 1 1.4 0L10 8.6l3.3-3.3a1 1 0 1 1 1.4 1.4L11.4 10l3.3 3.3a1 1 0 0 1-1.4 1.4L10 11.4l-3.3 3.3a1 1 0 0 1-1.4-1.4L8.6 10 5.3 6.7a1 1 0 0 1 0-1.4z"
            />
          </svg>
        </button>
      </header>
      <p class="mb-4 text-sm text-zinc-400">
        <template v-if="library.purpose.kind === 'attach'">
          Pick a molecule, then click which of its atoms bonds on.
        </template>
        <template v-else>
          Opening a molecule replaces the current one. You can undo it.
        </template>
      </p>

      <div class="relative mb-5">
        <!-- Magnifying glass -->
        <svg
          viewBox="0 0 20 20"
          class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13 13 4 4" />
        </svg>
        <input
          ref="searchInput"
          v-model="query"
          type="search"
          placeholder="Search by name"
          aria-label="Search molecules by name"
          class="block w-full rounded-lg bg-white/5 py-2 pr-3 pl-9 text-sm text-zinc-100 ring-1 ring-white/15 outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-sky-400"
          data-testid="library-search"
        />
      </div>

      <section
        v-if="!searching && library.purpose.kind === 'load'"
        class="mb-5"
        data-testid="separate-section"
      >
        <h3 class="text-sm font-medium text-zinc-300">
          Add separate atom or ion
        </h3>
        <p class="mb-2 text-xs text-zinc-500">
          Placed beside the molecule without a bond, e.g. sodium to make a salt.
          Set any atom's charge from its menu.
        </p>
        <SeparateAtomPicker @pick="library.addSeparate" />
      </section>

      <p
        v-if="searching && savedMatches === 0 && starterMatches === 0"
        class="mb-5 text-sm text-zinc-500"
        data-testid="library-no-matches"
      >
        No molecules match “{{ query.trim() }}”.
      </p>
      <section
        v-if="!searching || (savedMatches === 0 && starterMatches === 0)"
        class="mb-5"
        data-testid="formula-section"
      >
        <h3 class="text-sm font-medium text-zinc-300">
          From a formula or name
        </h3>
        <p class="mb-2 text-xs text-zinc-500">
          Write it out (CH3CH2OH) for that exact structure. A molecular formula
          (C2H6O) gives the best-known compound with it.
        </p>
        <FormulaInput :initial="searching ? query.trim() : ''" />
      </section>

      <section v-if="!searching || savedMatches > 0" class="mb-5">
        <h3 class="mb-2 text-sm font-medium text-zinc-300">My molecules</h3>
        <SavedList
          v-if="saved.molecules.length > 0"
          :query="query"
          @pick="library.pickSaved"
        />
        <p v-else class="text-sm text-zinc-500">
          Molecules you save appear here.
        </p>
      </section>

      <section v-if="!searching || starterMatches > 0">
        <h3 class="mb-2 text-sm font-medium text-zinc-300">
          Starter molecules
        </h3>
        <LibraryList
          :loading-id="library.loadingId"
          :query="query"
          @pick="library.pick"
        />
      </section>

    </div>
  </div>
</template>
