<script setup lang="ts">
import { computed } from "vue";
import { chargeLabel } from "../core/elements";
import { atomMenu } from "../core/menus";
import { useInteractionStore, type AtomPanel } from "../stores/interaction";
import { useLibraryStore } from "../stores/library";
import { useStereoStore } from "../stores/stereo";
import ChargeChoice from "./ChargeChoice.vue";
import StereoChoice from "./StereoChoice.vue";
import { useMoleculeStore } from "../stores/molecule";
import { useElementColor } from "./useElementColor";
import ElementGrid from "./ElementGrid.vue";
import RingIcon from "./RingIcon.vue";

const props = defineProps<{ atomId: number; panel: AtomPanel }>();

const interaction = useInteractionStore();
const molecule = useMoleculeStore();
const library = useLibraryStore();
const swatch = useElementColor();
const stereo = useStereoStore();
/** Set when this atom is a stereocentre (R/S possible) */
const centre = computed(() => stereo.centre(props.atomId));
const menu = computed(() => atomMenu(molecule.molecule, props.atomId));
const charge = computed(() => chargeLabel(menu.value.charge));
const title = computed(() => {
  switch (props.panel) {
    case "add":
      return `Add to ${menu.value.name}`;
    case "replace":
      return `Replace ${menu.value.name}`;
    default:
      return charge.value ? `${menu.value.name} ion` : menu.value.name;
  }
});
const replacingRemovesHydrogens = computed(() =>
  menu.value.replacements.some((option) => option.removesHydrogens > 0),
);
</script>

<template>
  <div data-testid="atom-menu">
    <header class="mb-3 flex items-center gap-2.5">
      <button
        v-if="panel !== 'actions'"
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
        :style="swatch(menu.element)"
      >
        {{ menu.element
        }}<sup v-if="charge" class="text-[0.6rem]">{{ charge }}</sup>
      </span>
      <div class="leading-tight">
        <div class="font-medium">
          {{ title }}
        </div>
        <div class="text-xs text-zinc-400" data-testid="slots">
          <template v-if="menu.valence === 0">Makes no bonds</template>
          <template v-else>
            {{ menu.usedSlots }} of {{ menu.valence }} bonds used
          </template>
        </div>
      </div>
    </header>

    <ChargeChoice
      v-if="panel === 'actions' && menu.charges.length > 0"
      :options="menu.charges"
      @pick="interaction.setCharge"
    />

    <StereoChoice
      v-if="panel === 'actions' && centre"
      title="Stereocentre"
      :labels="['R', 'S']"
      :current="centre.label"
      @pick="interaction.setCentreStereo"
    />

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
        class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-white/10"
        @click="interaction.showReplacePanel()"
      >
        <!-- Two arrows swapping -->
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4 text-zinc-400"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 7h11m0 0-3-3m3 3-3 3M16 13H5m0 0 3-3m-3 3 3 3" />
        </svg>
        <span>Replace atom</span>
      </button>
      <button
        type="button"
        class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left transition enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!menu.attach.ok"
        :title="menu.attach.ok ? undefined : menu.attach.reason"
        @click="library.openForAttach(atomId)"
      >
        <!-- Two linked atoms -->
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4 text-zinc-400"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="5.5" cy="14.5" r="3" />
          <circle cx="14.5" cy="5.5" r="3" />
          <path d="m7.7 12.3 4.6-4.6" />
        </svg>
        <span>Attach a molecule…</span>
      </button>
      <button
        type="button"
        class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left transition enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!menu.connect.ok"
        :title="menu.connect.ok ? undefined : menu.connect.reason"
        @click="interaction.startConnect()"
      >
        <!-- A bond closing a triangle into a ring -->
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4 text-zinc-400"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 15 10 4l6 11" />
          <path d="M4 15h12" stroke-dasharray="2 2.5" />
        </svg>
        <span>Bond to another atom…</span>
      </button>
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

    <div v-else-if="panel === 'replace'" class="flex flex-col gap-2">
      <ElementGrid
        :options="menu.replacements"
        @pick="interaction.replaceAtom"
      />
      <p v-if="replacingRemovesHydrogens" class="px-1 text-xs text-zinc-500">
        Hydrogens that no longer fit are removed.
      </p>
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
