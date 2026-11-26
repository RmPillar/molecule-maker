<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { ELEMENTS } from "../core/elements";
import { getAtom } from "../core/molecule";
import { useLibraryStore } from "../stores/library";
import { useMoleculeStore } from "../stores/molecule";
import { useSavedStore } from "../stores/saved";
import LibraryList from "./LibraryList.vue";
import SavedList from "./SavedList.vue";

const library = useLibraryStore();
const saved = useSavedStore();
const molecule = useMoleculeStore();

const title = computed(() => {
  const purpose = library.purpose;
  if (purpose.kind !== "attach") {
    return "Molecule library";
  }
  const { element } = getAtom(molecule.molecule, purpose.atomId);
  return `Attach a molecule to ${ELEMENTS[element].name.toLowerCase()}`;
});
const dialog = useTemplateRef<HTMLElement>("dialog");

function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.stopPropagation();
    library.close();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeyDown, true);
  dialog.value?.focus();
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
      <header class="mb-4 flex items-center justify-between">
        <h2 id="library-title" class="text-lg font-semibold">
          {{ title }}
        </h2>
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
          Loading a molecule replaces the current one. You can undo it.
        </template>
      </p>

      <section class="mb-5">
        <div class="mb-2 flex items-center justify-between gap-3">
          <h3 class="text-sm font-medium text-zinc-300">My molecules</h3>
          <button
            type="button"
            class="rounded-md px-2 py-1 text-sm text-zinc-300 ring-1 ring-white/15 transition hover:bg-white/10"
            @click="library.pickFile()"
          >
            Open a file…
          </button>
        </div>
        <SavedList
          v-if="saved.molecules.length > 0"
          @pick="library.pickSaved"
        />
        <p v-else class="text-sm text-zinc-500">
          Molecules you save appear here.
        </p>
      </section>

      <section>
        <h3 class="mb-2 text-sm font-medium text-zinc-300">
          Starter molecules
        </h3>
        <LibraryList :loading-id="library.loadingId" @pick="library.pick" />
      </section>
    </div>
  </div>
</template>
