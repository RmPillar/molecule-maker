<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { useLibraryStore } from "../stores/library";
import LibraryList from "./LibraryList.vue";

const library = useLibraryStore();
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
      class="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-zinc-900 p-5 text-zinc-100 shadow-2xl outline-none"
      data-testid="library-dialog"
    >
      <header class="mb-4 flex items-center justify-between">
        <h2 id="library-title" class="text-lg font-semibold">
          Molecule library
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
        Loading a molecule replaces the current one. You can undo it.
      </p>
      <LibraryList :loading-id="library.loadingId" @pick="library.pick" />
    </div>
  </div>
</template>
