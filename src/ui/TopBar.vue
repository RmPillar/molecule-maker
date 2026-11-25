<script setup lang="ts">
import { computed } from "vue";
import { fillableSlots } from "../core/menus";
import { useInteractionStore } from "../stores/interaction";
import { useMoleculeStore } from "../stores/molecule";

const interaction = useInteractionStore();
const molecule = useMoleculeStore();
const fillable = computed(() => fillableSlots(molecule.molecule));

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? "⌘" : "Ctrl+";
</script>

<template>
  <header
    class="flex items-center gap-4 border-b border-white/10 bg-zinc-900/70 px-4 py-2 text-zinc-100 backdrop-blur"
  >
    <h1 class="text-base font-semibold tracking-tight">Molecule Maker</h1>

    <div class="ml-auto flex items-center gap-1">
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
