<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { useMoleculeStore } from "../stores/molecule";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  useSavedStore,
} from "../stores/saved";
import { useSessionStore } from "../stores/session";
import { useToastStore } from "../stores/toast";

/** Names and describes a molecule being saved to My molecules, or edits one */
const saved = useSavedStore();
const toast = useToastStore();
const session = useSessionStore();
const editor = saved.editor!;

const name = ref(editor.details.name);
const description = ref(editor.details.description);
const nameInput = useTemplateRef<HTMLInputElement>("nameInput");

const title = computed(() =>
  editor.kind === "edit" ? "Edit saved molecule" : "Save to My molecules",
);
const updating = editor.kind === "new" && editor.existingId !== null;
const canSave = computed(() => name.value.trim().length > 0);

function submit() {
  if (!canSave.value) {
    return;
  }
  const label = name.value.trim();
  // Afterwards it's the saved copy, unless a follow-on step (starting a new
  // molecule) has already replaced it
  const molecule = editor.kind === "new" ? editor.molecule : null;
  const { ok, savedId } = saved.submit({
    name: name.value,
    description: description.value,
  });
  if (savedId && molecule && molecule === useMoleculeStore().molecule) {
    session.track({ kind: "saved", id: savedId });
  }
  if (!ok) {
    toast.show(`Couldn't save ${label} to My molecules`, "error");
  } else if (editor.kind === "edit") {
    toast.show(`Updated ${label}`);
  } else {
    toast.show(`Saved ${label} to My molecules`);
  }
}

// Escape closes this dialog only, not the library underneath
function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.stopImmediatePropagation();
    saved.cancelEditing();
  }
}
onMounted(() => {
  window.addEventListener("keydown", onKeyDown, true);
  // Ready to type a new name straight away
  nameInput.value?.focus();
  nameInput.value?.select();
});
onBeforeUnmount(() => window.removeEventListener("keydown", onKeyDown, true));
</script>

<template>
  <div
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    @click.self="saved.cancelEditing()"
  >
    <form
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-title"
      class="panel-border w-full max-w-md rounded-2xl bg-zinc-900 p-5 text-zinc-100"
      data-testid="save-dialog"
      @submit.prevent="submit"
    >
      <h2 id="save-title" class="text-lg font-semibold">{{ title }}</h2>
      <p v-if="updating" class="mt-1 text-sm text-zinc-400">
        This molecule is already in My molecules; saving updates it.
      </p>

      <label class="mt-4 block text-sm font-medium text-zinc-300">
        Name
        <input
          ref="nameInput"
          v-model="name"
          type="text"
          required
          :maxlength="MAX_NAME_LENGTH"
          class="mt-1 block w-full rounded-lg bg-white/5 px-3 py-2 font-normal text-zinc-100 ring-1 ring-white/15 outline-none focus:ring-2 focus:ring-sky-400"
        />
      </label>

      <label class="mt-3 block text-sm font-medium text-zinc-300">
        Description
        <span class="font-normal text-zinc-500">(optional)</span>
        <textarea
          v-model="description"
          rows="3"
          :maxlength="MAX_DESCRIPTION_LENGTH"
          placeholder="What it is, where it's from, why you made it…"
          class="mt-1 block w-full resize-none rounded-lg bg-white/5 px-3 py-2 font-normal text-zinc-100 ring-1 ring-white/15 outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-sky-400"
        />
      </label>

      <div class="mt-5 flex justify-end gap-2">
        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm text-zinc-300 transition hover:bg-white/10"
          @click="saved.cancelEditing()"
        >
          Cancel
        </button>
        <button
          type="submit"
          class="rounded-lg bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 transition enabled:hover:bg-zinc-200 disabled:opacity-40"
          :disabled="!canSave"
        >
          Save
        </button>
      </div>
    </form>
  </div>
</template>
