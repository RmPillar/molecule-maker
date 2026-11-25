<script setup lang="ts">
import { computed } from "vue";
import { fillableSlots } from "../core/menus";
import { useDisplayStore } from "../stores/display";
import { useInteractionStore } from "../stores/interaction";
import { useLibraryStore } from "../stores/library";
import { useMoleculeStore } from "../stores/molecule";
import { useFileActions } from "./useFileActions";

const interaction = useInteractionStore();
const display = useDisplayStore();
const modes = [
  {
    mode: "simple",
    label: "Simple",
    hint: "Straight chains and right angles, like a textbook drawing",
  },
  {
    mode: "realistic",
    label: "Realistic",
    hint: "Real bond angles and lengths, calculated with the MMFF94 force field",
  },
] as const;
const molecule = useMoleculeStore();
const library = useLibraryStore();
const files = useFileActions();
const fillable = computed(() => fillableSlots(molecule.molecule));

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? "⌘" : "Ctrl+";
</script>

<template>
  <header
    class="flex items-center gap-4 overflow-x-auto border-b border-white/10 bg-zinc-900/70 px-4 py-2 whitespace-nowrap text-zinc-100 backdrop-blur"
  >
    <h1 class="hidden text-base font-semibold tracking-tight sm:block">
      Molecule Maker
    </h1>

    <nav class="flex items-center gap-1" aria-label="File">
      <button
        type="button"
        class="rounded-lg p-2 text-zinc-300 transition enabled:hover:bg-white/10 enabled:hover:text-zinc-100 disabled:opacity-30"
        :disabled="molecule.isEmpty"
        title="New molecule"
        aria-label="New molecule"
        @click="files.newMolecule()"
      >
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
            d="M11 2.5H5.5a1.5 1.5 0 0 0-1.5 1.5v12a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5V7.5z"
          />
          <path d="M11 2.5v5h5M10 10v5M7.5 12.5h5" />
        </svg>
      </button>
      <button
        type="button"
        class="rounded-lg p-2 text-zinc-300 transition hover:bg-white/10 hover:text-zinc-100"
        :title="`Open a saved molecule (${mod}O)`"
        aria-label="Open"
        @click="files.pickFile()"
      >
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
      </button>
      <button
        type="button"
        class="rounded-lg p-2 text-zinc-300 transition enabled:hover:bg-white/10 enabled:hover:text-zinc-100 disabled:opacity-30"
        :disabled="molecule.isEmpty"
        :title="`Save to a file (${mod}S)`"
        aria-label="Save"
        @click="files.save()"
      >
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
            d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M3.5 13.5v1.5A1.5 1.5 0 0 0 5 16.5h10a1.5 1.5 0 0 0 1.5-1.5v-1.5"
          />
        </svg>
      </button>
      <button
        type="button"
        class="ml-1 rounded-lg px-3 py-1.5 text-sm text-zinc-200 ring-1 ring-white/10 transition hover:bg-white/10"
        title="Start from a common molecule"
        @click="library.open()"
      >
        Library
      </button>
    </nav>

    <div class="ml-auto flex items-center gap-3">
      <span
        v-if="display.mode === 'realistic' && display.status !== 'ready'"
        class="flex items-center gap-2 text-xs"
        :class="
          display.status === 'failed' ? 'text-amber-300' : 'text-zinc-400'
        "
        role="status"
        data-testid="shape-status"
      >
        <span
          v-if="display.status === 'calculating'"
          class="h-3 w-3 animate-spin rounded-full border-2 border-zinc-500 border-t-zinc-200"
          aria-hidden="true"
        />
        {{
          display.status === "calculating"
            ? "Calculating shape…"
            : "Couldn't calculate a realistic shape"
        }}
      </span>
      <button
        type="button"
        class="rounded-lg p-2 text-zinc-300 transition enabled:hover:bg-white/10 enabled:hover:text-zinc-100 disabled:opacity-30"
        :disabled="molecule.isEmpty"
        title="Fit the molecule to the view (F)"
        aria-label="Fit to view"
        @click="display.requestFit()"
      >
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
            d="M3 7V4.5A1.5 1.5 0 0 1 4.5 3H7M13 3h2.5A1.5 1.5 0 0 1 17 4.5V7M17 13v2.5a1.5 1.5 0 0 1-1.5 1.5H13M7 17H4.5A1.5 1.5 0 0 1 3 15.5V13"
          />
          <circle cx="10" cy="10" r="2.5" />
        </svg>
      </button>
      <div
        class="flex rounded-lg bg-white/5 p-0.5 ring-1 ring-white/10"
        role="radiogroup"
        aria-label="Display mode"
      >
        <button
          v-for="option in modes"
          :key="option.mode"
          type="button"
          role="radio"
          :aria-checked="display.mode === option.mode"
          class="rounded-md px-3 py-1 text-sm transition"
          :class="
            display.mode === option.mode
              ? 'bg-zinc-100 text-zinc-900 shadow'
              : 'text-zinc-300 hover:text-zinc-100'
          "
          :title="option.hint"
          @click="display.setMode(option.mode)"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <div class="flex items-center gap-1">
      <button
        type="button"
        class="rounded-lg p-2 text-zinc-300 transition enabled:hover:bg-white/10 enabled:hover:text-zinc-100 disabled:opacity-30"
        :disabled="!molecule.canUndo"
        :title="`Undo (${mod}Z)`"
        aria-label="Undo"
        @click="interaction.undo()"
      >
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M7 4 3 8l4 4" />
          <path d="M3 8h9a5 5 0 0 1 0 10H9" />
        </svg>
      </button>
      <button
        type="button"
        class="rounded-lg p-2 text-zinc-300 transition enabled:hover:bg-white/10 enabled:hover:text-zinc-100 disabled:opacity-30"
        :disabled="!molecule.canRedo"
        :title="`Redo (${mod}⇧Z)`"
        aria-label="Redo"
        @click="interaction.redo()"
      >
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m13 4 4 4-4 4" />
          <path d="M17 8H8a5 5 0 0 0 0 10h3" />
        </svg>
      </button>

      <div class="mx-2 h-5 w-px bg-white/10" />

      <button
        type="button"
        class="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-zinc-200 ring-1 ring-white/10 transition enabled:hover:bg-white/10 disabled:opacity-30"
        :disabled="fillable === 0"
        title="Bond a hydrogen to every empty slot"
        @click="interaction.fillHydrogens()"
      >
        <span
          class="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-100 text-[10px] font-semibold text-zinc-900"
          >H</span
        >
        Fill hydrogens
        <span
          v-if="fillable > 0"
          class="rounded-full bg-white/10 px-1.5 text-xs text-zinc-300 tabular-nums"
          data-testid="fillable"
          >{{ fillable }}</span
        >
      </button>
    </div>
  </header>
</template>
