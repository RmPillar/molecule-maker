<script setup lang="ts">
import { computed } from "vue";
import { fillableSlots } from "../core/menus";
import {
  useDisplayStore,
  type DisplayMode,
  type MeasureMode,
  type Theme,
} from "../stores/display";
import { useInteractionStore } from "../stores/interaction";
import { useLibraryStore } from "../stores/library";
import { useMoleculeStore } from "../stores/molecule";
import ToolButton from "./ToolButton.vue";
import type { Choice, MenuAction } from "./choice";
import ToolChoice from "./ToolChoice.vue";
import ToolMenu from "./ToolMenu.vue";
import { useElementColor } from "./useElementColor";
import { useFileActions } from "./useFileActions";

const interaction = useInteractionStore();
const display = useDisplayStore();
const molecule = useMoleculeStore();
const library = useLibraryStore();
const files = useFileActions();
const fillable = computed(() => fillableSlots(molecule.molecule));
const swatch = useElementColor();

const modes: Choice<DisplayMode>[] = [
  {
    value: "simple",
    label: "Simple",
    hint: "Straight chains and right angles, like a textbook drawing",
  },
  {
    value: "realistic",
    label: "Realistic",
    hint: "Real bond angles and lengths, from the MMFF94 force field",
  },
  {
    value: "stick",
    label: "Stick",
    hint: "A flat skeletal drawing: carbons at the corners, hydrogens implied",
  },
];
const modeLabel = computed(
  () => modes.find((option) => option.value === display.mode)!.label,
);

const measures: Choice<MeasureMode>[] = [
  { value: "off", label: "Off" },
  {
    value: "hover",
    label: "On hover",
    hint: "Point at a bond to see its length",
  },
  {
    value: "all",
    label: "Always",
    hint: "Label every bond with its length",
  },
];
const measureLabel = computed(
  () => measures.find((option) => option.value === display.measure)!.label,
);

const themes: Choice<Theme>[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  {
    value: "auto",
    label: "Auto",
    hint: "Follow your browser or system setting",
  },
];
const themeLabel = computed(
  () => themes.find((option) => option.value === display.theme)!.label,
);

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? "⌘" : "Ctrl+";

const saveActions: MenuAction[] = [
  {
    label: "Save to My molecules",
    hint: "Kept in this browser, ready to open or attach",
    shortcut: `${mod}S`,
    run: () => files.saveToLibrary(),
  },
  {
    label: "Download file",
    hint: "A .molecule.json file you can keep or share",
    shortcut: isMac ? "⇧⌘S" : "Ctrl+Shift+S",
    run: () => files.download(),
  },
];

// Shown below the display mode button, except while a banner (choosing a
// side, attaching, bonding) sits in that space
const bannerShowing = computed(() =>
  ["choose", "attach", "connect"].includes(interaction.state.kind),
);
const shapeBusy = computed(
  () =>
    display.mode === "realistic" &&
    display.status !== "ready" &&
    !bannerShowing.value,
);
</script>

<template>
  <nav
    class="toolbar flex items-stretch gap-0.5 panel-border rounded-full sm:gap-1 bg-zinc-900 p-(--menu-padding) text-zinc-100"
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
    <ToolMenu
      label="Save"
      hint="Save/Download"
      :actions="saveActions"
      :disabled="molecule.isEmpty"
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
        <!-- Floppy disk: body with a clipped corner, shutter and label -->
        <path
          d="M4.5 3h9.25L17 6.25v9.25a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15.5v-11A1.5 1.5 0 0 1 4.5 3z"
        />
        <path d="M6.5 3v3.5h6V3" />
        <path d="M6 17v-5h8v5" />
      </svg>
    </ToolMenu>
    <ToolButton
      label="Library"
      hint="Library"
      :shortcut="`${mod}O`"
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
    <ToolChoice
      label="Display mode"
      :hint="`Display mode: ${modeLabel}`"
      :options="modes"
      :model-value="display.mode"
      :quiet="shapeBusy"
      @update:model-value="display.setMode"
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

      <template #status="{ open }">
        <!-- Stays below the button while the shape is worked out -->
        <span
          v-if="shapeBusy && !open"
          class="below absolute left-1/2 flex -translate-x-1/2 items-center gap-2 panel-border rounded-lg bg-zinc-900 px-2.5 py-1.5 text-sm whitespace-nowrap"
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
    </ToolChoice>
    <ToolChoice
      label="Bond lengths"
      :hint="`Bond lengths: ${measureLabel}`"
      :options="measures"
      :model-value="display.measure"
      @update:model-value="display.setMeasure"
    >
      <!-- A ruler, lit while lengths are shown -->
      <svg
        viewBox="0 0 20 20"
        class="h-5 w-5"
        :class="{ 'text-sky-300': display.measure !== 'off' }"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M2.9 13.5 13.5 2.9l3.6 3.6L6.5 17.1z" />
        <path d="m6 10.4 1.6 1.6M8.3 8.1l1 1M10.6 5.8l1.6 1.6M12.9 3.5l1 1" />
      </svg>
    </ToolChoice>
    <ToolChoice
      label="Theme"
      :hint="`Theme: ${themeLabel}`"
      :options="themes"
      :model-value="display.theme"
      @update:model-value="display.setTheme"
    >
      <!-- Sun, moon, or half-filled circle for auto -->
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
        <template v-if="display.theme === 'light'">
          <circle cx="10" cy="10" r="3.25" />
          <path
            d="M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1 1M14.3 14.3l1 1M4.7 15.3l1-1M14.3 5.7l1-1"
          />
        </template>
        <path
          v-else-if="display.theme === 'dark'"
          d="M16.5 12.2A6.5 6.5 0 0 1 7.8 3.5a6.5 6.5 0 1 0 8.7 8.7z"
        />
        <template v-else>
          <circle cx="10" cy="10" r="6.5" />
          <path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" />
        </template>
      </svg>
    </ToolChoice>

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
          class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ring-1 ring-white/15"
          :style="swatch('H')"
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
  top: calc(100% + var(--menu-padding) + var(--panel-border-width) + 0.5rem);
}
</style>
