<script setup lang="ts">
import { computed } from "vue";
import { atomMenu } from "../core/menus";
import { useInteractionStore } from "../stores/interaction";
import { useMoleculeStore } from "../stores/molecule";
import { cssColor, textOn } from "./colors";
import ElementGrid from "./ElementGrid.vue";
import RingIcon from "./RingIcon.vue";

const props = defineProps<{ atomId: number; panel: "actions" | "add" }>();

const interaction = useInteractionStore();
const molecule = useMoleculeStore();
const menu = computed(() => atomMenu(molecule.molecule, props.atomId));
</script>

<template>
  <div data-testid="atom-menu">
    <header class="mb-3 flex items-center gap-2.5">
      <button
        v-if="panel === 'add'"
        type="button"
        class="-ml-1 rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
        aria-label="Back"
        @click="interaction.showActions()"
      >
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M12.7 4.3a1 1 0 0 1 0 1.4L8.4 10l4.3 4.3a1 1 0 0 1-1.4 1.4l-5-5a1 1 0 0 1 0-1.4l5-5a1 1 0 0 1 1.4 0z"
          />
        </svg>
      </button>
      <span
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-1 ring-white/15"
        :style="{ background: cssColor(menu.color), color: textOn(menu.color) }"
      >
        {{ menu.element }}
      </span>
      <div class="leading-tight">
        <div class="font-medium">
          {{ panel === "add" ? `Add to ${menu.name}` : menu.name }}
        </div>
        <div class="text-xs text-zinc-400" data-testid="slots">
          {{ menu.usedSlots }} of {{ menu.valence }} bonds used
        </div>
      </div>
    </header>

    <div v-if="panel === 'actions'" class="flex flex-col gap-1">
      <button
        type="button"
        class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left transition enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!menu.add.ok"
        @click="interaction.showAddPanel()"
      >
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4 text-zinc-400"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M10 4a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2h-4v4a1 1 0 1 1-2 0v-4H5a1 1 0 1 1 0-2h4V5a1 1 0 0 1 1-1z"
          />
        </svg>
        <span>Add atom or ring</span>
      </button>
      <p v-if="!menu.add.ok" class="px-2.5 pb-1 text-xs text-zinc-500">
        {{ menu.add.reason }}
      </p>
      <button
        type="button"
        class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-red-300 transition hover:bg-red-500/15"
        @click="interaction.removeAtom()"
      >
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M8 3a1 1 0 0 0-1 1v1H4a1 1 0 0 0 0 2h.1l.8 9.1A2 2 0 0 0 6.9 18h6.2a2 2 0 0 0 2-1.9L15.9 7h.1a1 1 0 1 0 0-2h-3V4a1 1 0 0 0-1-1H8z"
          />
        </svg>
        <span>Remove atom</span>
        <kbd class="ml-auto text-xs text-zinc-500">Del</kbd>
      </button>
    </div>

    <div v-else class="flex flex-col gap-3">
      <ElementGrid :options="menu.elements" @pick="interaction.addAtom" />
      <div>
        <div
          class="mb-1 px-1 text-xs font-medium tracking-wide text-zinc-500 uppercase"
        >
          Rings
        </div>
        <div class="flex flex-col">
          <button
            v-for="ring in menu.rings"
            :key="ring.kind"
            type="button"
            class="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
            :disabled="!ring.availability.ok"
            :title="ring.availability.ok ? undefined : ring.availability.reason"
            :data-ring="ring.kind"
            @click="interaction.addRing(ring.kind)"
          >
            <RingIcon
              :size="ring.size"
              :aromatic="ring.aromatic"
              class="text-zinc-300"
            />
            <span>{{ ring.name }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
