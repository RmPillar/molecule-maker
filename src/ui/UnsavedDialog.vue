<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { useInfoStore } from "../stores/info";
import { useMoleculeStore } from "../stores/molecule";
import { useSavedStore } from "../stores/saved";
import { useSessionStore } from "../stores/session";
import { useToastStore } from "../stores/toast";
import { useFileActions } from "./useFileActions";

/**
 * Asked before starting a new molecule when the open one has unsaved
 * changes. What's offered depends on where it came from: one opened from My
 * molecules can be saved over or saved as new; anything else as new.
 */
const session = useSessionStore();
const saved = useSavedStore();
const molecule = useMoleculeStore();
const info = useInfoStore();
const toast = useToastStore();
const files = useFileActions();
const dialog = useTemplateRef<HTMLElement>("dialog");

const entry = session.savedEntry;

const message = computed(() => {
  const origin = session.origin;
  if (entry) {
    return `You've changed “${entry.name}” since you opened it.`;
  }
  if (origin.kind === "starter") {
    return `You've changed ${origin.title} from the starter molecules. You can save your version to My molecules.`;
  }
  if (origin.kind === "file") {
    return `You've changed ${origin.name} since you opened it.`;
  }
  return "This molecule isn't saved yet.";
});

function cancel() {
  session.asking = false;
}

function saveChanges() {
  if (!entry) {
    return;
  }
  if (saved.overwrite(entry.id, molecule.molecule)) {
    toast.show(`Saved changes to ${entry.name}`);
    files.startOver();
  } else {
    toast.show(`Couldn't save changes to ${entry.name}`, "error");
  }
}

/** Names it in the save dialog, then starts the new molecule */
function saveAsNew() {
  session.asking = false;
  saved.startSaving(molecule.molecule, info.name, {
    then: () => files.startOver(),
  });
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.stopImmediatePropagation();
    cancel();
  }
}
onMounted(() => {
  window.addEventListener("keydown", onKeyDown, true);
  dialog.value?.querySelector<HTMLButtonElement>("button")?.focus();
});
onBeforeUnmount(() => window.removeEventListener("keydown", onKeyDown, true));
</script>

<template>
  <div
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    @click.self="cancel"
  >
    <div
      ref="dialog"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="unsaved-title"
      aria-describedby="unsaved-message"
      class="panel-border w-full max-w-sm rounded-2xl bg-zinc-900 p-5 text-zinc-100"
      data-testid="unsaved-dialog"
    >
      <h2 id="unsaved-title" class="text-lg font-semibold">
        Save before starting again?
      </h2>
      <p id="unsaved-message" class="mt-1 text-sm text-zinc-400">
        {{ message }}
      </p>

      <div class="mt-5 flex flex-col gap-2">
        <template v-if="entry">
          <button
            type="button"
            class="rounded-lg bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900 transition hover:bg-zinc-200"
            @click="saveChanges"
          >
            Save changes to “{{ entry.name }}”
          </button>
          <button
            type="button"
            class="rounded-lg px-3 py-2 text-sm text-zinc-100 ring-1 ring-white/15 transition hover:bg-white/10"
            @click="saveAsNew"
          >
            Save as a new molecule…
          </button>
        </template>
        <button
          v-else
          type="button"
          class="rounded-lg bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900 transition hover:bg-zinc-200"
          @click="saveAsNew"
        >
          Save to My molecules…
        </button>

        <div class="mt-1 flex justify-between gap-2">
          <button
            type="button"
            class="rounded-lg px-3 py-1.5 text-sm text-red-300 transition hover:bg-red-500/15"
            @click="files.startOver()"
          >
            Don't save
          </button>
          <button
            type="button"
            class="rounded-lg px-3 py-1.5 text-sm text-zinc-300 transition hover:bg-white/10"
            @click="cancel"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
