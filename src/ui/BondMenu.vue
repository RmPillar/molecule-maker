<script setup lang="ts">
import { computed } from "vue";
import { bondMenu } from "../core/menus";
import { useInteractionStore } from "../stores/interaction";
import { useMoleculeStore } from "../stores/molecule";
import { useStereoStore } from "../stores/stereo";
import StereoChoice from "./StereoChoice.vue";

const props = defineProps<{ bondId: number }>();

const interaction = useInteractionStore();
const molecule = useMoleculeStore();
const menu = computed(() => bondMenu(molecule.molecule, props.bondId));
const stereo = useStereoStore();
/** Set when this double bond can be E or Z */
const configuration = computed(() => stereo.bond(props.bondId));
</script>

<template>
  <div data-testid="bond-menu">
    <header class="mb-3">
      <div class="font-medium">{{ menu.label }} bond</div>
      <div class="text-xs text-zinc-400">
        Currently {{ menu.orderName.toLowerCase() }}
      </div>
      <p
        v-if="menu.aromatic"
        class="mt-1.5 text-xs leading-snug text-zinc-500"
        data-testid="aromatic-note"
      >
        Part of an aromatic ring, drawn with a circle for its shared electrons.
        Changing it breaks the pattern.
      </p>
    </header>

    <StereoChoice
      v-if="configuration"
      title="Double bond"
      :labels="['E', 'Z']"
      :current="configuration.label"
      @pick="interaction.setBondStereoLabel"
    />

    <div class="flex flex-col gap-1">
      <button
        v-for="option in menu.options"
        :key="option.order"
        type="button"
        class="flex items-center gap-3 rounded-lg px-2.5 py-2 text-left transition enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
        :class="{ 'bg-sky-500/15 ring-1 ring-sky-400/40': option.current }"
        :disabled="!option.availability.ok"
        :title="option.availability.ok ? undefined : option.availability.reason"
        :data-order="option.order"
        @click="interaction.setBondOrder(option.order)"
      >
        <svg
          viewBox="0 0 24 12"
          class="h-3 w-6 shrink-0 text-zinc-300"
          aria-hidden="true"
        >
          <line
            v-for="i in option.order"
            :key="i"
            x1="2"
            x2="22"
            :y1="6 + (i - (option.order + 1) / 2) * 3.5"
            :y2="6 + (i - (option.order + 1) / 2) * 3.5"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          />
        </svg>
        <span class="flex flex-col leading-tight">
          <span>{{ option.name }}</span>
          <span v-if="!option.availability.ok" class="text-xs text-zinc-500">
            {{ option.availability.reason }}
          </span>
          <span
            v-else-if="option.removesHydrogens > 0"
            class="text-xs text-amber-300/80"
          >
            Removes {{ option.removesHydrogens }} H
          </span>
        </span>
        <svg
          v-if="option.current"
          viewBox="0 0 20 20"
          class="ml-auto h-4 w-4 text-sky-300"
          fill="currentColor"
          aria-label="Current"
        >
          <path
            d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0z"
          />
        </svg>
      </button>
    </div>

    <div class="mt-2 border-t border-white/10 pt-2">
      <button
        type="button"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-red-300 transition enabled:hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!menu.remove.ok"
        :title="menu.remove.ok ? undefined : menu.remove.reason"
        @click="interaction.removeBond()"
      >
        <svg
          viewBox="0 0 20 20"
          class="h-4 w-4 shrink-0"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M8 3a1 1 0 0 0-1 1v1H4a1 1 0 0 0 0 2h.1l.8 9.1A2 2 0 0 0 6.9 18h6.2a2 2 0 0 0 2-1.9L15.9 7h.1a1 1 0 1 0 0-2h-3V4a1 1 0 0 0-1-1H8z"
          />
        </svg>
        <span class="flex flex-col leading-tight">
          <span>Remove bond</span>
          <span v-if="!menu.remove.ok" class="text-xs text-zinc-500">
            Only ring bonds can be removed
          </span>
        </span>
        <kbd v-if="menu.remove.ok" class="ml-auto text-xs text-zinc-500"
          >Del</kbd
        >
      </button>
    </div>
  </div>
</template>
