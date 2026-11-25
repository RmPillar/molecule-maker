<script setup lang="ts">
import type { ElementSymbol } from "../core/elements";
import type { ElementOption } from "../core/menus";
import { cssColor, textOn } from "./colors";

defineProps<{ options: readonly ElementOption[] }>();
const emit = defineEmits<{ pick: [symbol: ElementSymbol] }>();
</script>

<template>
  <div class="grid grid-cols-5 gap-1.5">
    <button
      v-for="option in options"
      :key="option.symbol"
      type="button"
      class="group flex flex-col items-center gap-0.5 rounded-lg p-1 transition enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
      :disabled="!option.availability.ok"
      :title="option.availability.ok ? option.name : option.availability.reason"
      :aria-label="option.name"
      :data-element="option.symbol"
      @click="emit('pick', option.symbol)"
    >
      <span
        class="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ring-1 ring-white/15 transition group-enabled:group-hover:scale-110"
        :style="{
          background: cssColor(option.color),
          color: textOn(option.color),
        }"
      >
        {{ option.symbol }}
      </span>
    </button>
  </div>
</template>
