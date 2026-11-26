<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { fillableSlots } from "../core/menus";
import { useDisplayStore, type DisplayMode } from "../stores/display";
import { useInteractionStore } from "../stores/interaction";
import { useLibraryStore } from "../stores/library";
import { useMoleculeStore } from "../stores/molecule";
import PopTransition from "./PopTransition.vue";
import ToolButton from "./ToolButton.vue";
import { useFileActions } from "./useFileActions";

const interaction = useInteractionStore();
const display = useDisplayStore();
const molecule = useMoleculeStore();
const library = useLibraryStore();
const files = useFileActions();
const fillable = computed(() => fillableSlots(molecule.molecule));

const modes = [
  {
    mode: "simple",
    label: "Simple",
    hint: "Straight chains and right angles, like a textbook drawing",
  },
  {
    mode: "realistic",
    label: "Realistic",
    hint: "Real bond angles and lengths, from the MMFF94 force field",
  },
] as const;

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? "⌘" : "Ctrl+";

// The display mode menu drops down below its button
const modeMenuOpen = ref(false);
const modeItem = useTemplateRef<HTMLElement>("modeItem");

function pickMode(mode: DisplayMode) {
  display.setMode(mode);
  modeMenuOpen.value = false;
}

function onPointerDown(event: PointerEvent) {
  if (!modeItem.value?.contains(event.target as Node)) {
    modeMenuOpen.value = false;
  }
}
function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    modeMenuOpen.value = false;
  }
}
watch(modeMenuOpen, (open) => {
  if (open) {
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
  } else {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("keydown", onKeyDown);
  }
});
onBeforeUnmount(() => (modeMenuOpen.value = false));

const shapeBusy = computed(
  () => display.mode === "realistic" && display.status !== "ready",
);
</script>

<template>
  <nav
    class="toolbar flex items-stretch gap-0.5 rounded-full sm:gap-1 bg-zinc-900 p-(--menu-padding) text-zinc-100"
    aria-label="Tools"
  >
    <ToolButton
      label="New molecule"
      :disabled="molecule.isEmpty"
      @click="files.newMolecule()"
    >
      <svg
        viewBox="0 0 20 20"
        class="h-5 w-5"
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
    </ToolButton>
    <ToolButton
      label="Open"
      hint="Open a saved molecule"
      :shortcut="`${mod}O`"
      @click="files.pickFile()"
    >
      <svg
        viewBox="0 0 20 20"
        class="h-5 w-5"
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
    </ToolButton>
    <ToolButton
      label="Save"
      hint="Save to a file"
      :shortcut="`${mod}S`"
      :disabled="molecule.isEmpty"
      @click="files.save()"
    >
      <svg
        viewBox="0 0 20 20"
        class="h-5 w-5"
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
    </ToolButton>
    <ToolButton
      label="Library"
      hint="Library of common molecules"
      @click="library.open()"
    >
      <!-- Books on a shelf -->
      <svg
        viewBox="0 0 20 20"
        class="h-5 w-5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="3.5" width="3.5" height="13" rx="0.75" />
        <rect x="6.5" y="6" width="3.5" height="10.5" rx="0.75" />
        <path d="m11.4 6.9 3-.85 2.9 10.1-3 .85z" />
        <path d="M3 9h3.5M6.5 9.5H10" />
      </svg>
    </ToolButton>

    <div class="mx-1 my-auto h-6 w-px bg-white/15" aria-hidden="true" />

    <ToolButton
      label="Fit to view"
      hint="Fit the molecule to the view"
      shortcut="F"
      :disabled="molecule.isEmpty"
      @click="display.requestFit()"
    >
      <svg
        viewBox="0 0 20 20"
        class="h-5 w-5"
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
    </ToolButton>
    <div ref="modeItem">
      <ToolButton
        label="Display mode"
        :hint="`Display mode: ${display.mode === 'simple' ? 'Simple' : 'Realistic'}`"
        :quiet="modeMenuOpen || shapeBusy"
        aria-haspopup="menu"
        :aria-expanded="modeMenuOpen"
        aria-controls="mode-menu"
        :class="{ 'bg-white/10 text-zinc-50': modeMenuOpen }"
        @click="modeMenuOpen = !modeMenuOpen"
      >
        <!-- A cube: the molecule's shape -->
        <svg
          viewBox="0 0 20 20"
          class="h-5 w-5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M10 2.5 16.5 6v8L10 17.5 3.5 14V6z" />
          <path d="M3.5 6 10 9.5 16.5 6M10 9.5v8" />
        </svg>

        <template #popup>
          <PopTransition>
            <div
              v-if="modeMenuOpen"
              id="mode-menu"
              class="below absolute left-1/2 w-72 -translate-x-1/2 rounded-2xl bg-zinc-900 p-1.5 text-sm"
              role="menu"
              aria-label="Display mode"
            >
              <button
                v-for="option in modes"
                :key="option.mode"
                type="button"
                role="menuitemradio"
                :aria-checked="display.mode === option.mode"
                class="flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
                @click="pickMode(option.mode)"
              >
                <span
                  class="mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full ring-2"
                  :class="
                    display.mode === option.mode
                      ? 'ring-zinc-100'
                      : 'ring-zinc-600'
                  "
                  aria-hidden="true"
                >
                  <span
                    v-if="display.mode === option.mode"
                    class="h-1.5 w-1.5 rounded-full bg-zinc-100"
                  />
                </span>
                <span>
                  <span class="block font-medium text-zinc-100">{{
                    option.label
                  }}</span>
                  <span class="block text-xs leading-snug text-zinc-400">{{
                    option.hint
                  }}</span>
                </span>
              </button>
            </div>
          </PopTransition>

          <!-- Stays below the button while the shape is worked out -->
          <span
            v-if="shapeBusy && !modeMenuOpen"
            class="below absolute left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-sm whitespace-nowrap"
            :class="
              display.status === 'failed' ? 'text-amber-300' : 'text-zinc-300'
            "
            role="status"
            data-testid="shape-status"
          >
            <span
              v-if="display.status === 'calculating'"
              class="h-3 w-3 animate-spin rounded-full border-2 border-zinc-600 border-t-zinc-200"
              aria-hidden="true"
            />
            {{
              display.status === "calculating"
                ? "Calculating shape…"
                : "Couldn't calculate a realistic shape"
            }}
          </span>
        </template>
      </ToolButton>
    </div>

    <div class="mx-1 my-auto h-6 w-px bg-white/15" aria-hidden="true" />

    <ToolButton
      label="Undo"
      :shortcut="`${mod}Z`"
      :disabled="!molecule.canUndo"
      @click="interaction.undo()"
    >
      <svg
        viewBox="0 0 20 20"
        class="h-5 w-5"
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
    </ToolButton>
    <ToolButton
      label="Redo"
      :shortcut="`${mod}⇧Z`"
      :disabled="!molecule.canRedo"
      @click="interaction.redo()"
    >
      <svg
        viewBox="0 0 20 20"
        class="h-5 w-5"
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
    </ToolButton>

    <div class="mx-1 my-auto h-6 w-px bg-white/15" aria-hidden="true" />

    <ToolButton
      label="Fill hydrogens"
      :hint="
        fillable > 0
          ? `Fill ${fillable} empty ${fillable === 1 ? 'slot' : 'slots'} with hydrogen`
          : 'Fill empty slots with hydrogen'
      "
      :disabled="fillable === 0"
      @click="interaction.fillHydrogens()"
    >
      <!-- A hydrogen atom, with the number of slots it would fill -->
      <span class="relative">
        <span
          class="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 text-xs font-bold text-zinc-900"
          >H</span
        >
        <span
          v-if="fillable > 0"
          class="absolute -top-2 -right-2.5 min-w-4 rounded-full bg-zinc-600 px-1 text-[10px] leading-4 font-semibold text-zinc-50 tabular-nums ring-2 ring-zinc-900"
          data-testid="fillable"
          >{{ fillable }}</span
        >
      </span>
    </ToolButton>
  </nav>
</template>

<style scoped>
.toolbar {
  --menu-padding: 0.375rem;
}

/* Drop-downs line up with the toolbar's bottom edge, like the tooltips */
.below {
  top: calc(100% + var(--menu-padding) + 0.5rem);
}
</style>
