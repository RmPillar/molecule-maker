<script setup lang="ts">
import type { ChargeOption } from "../core/menus";

/**
 * A "−2 −1 0 +1 +2" row for an atom's charge, showing only the charges its
 * element allows. Charges its bonds wouldn't fit are greyed out, with why.
 */
defineProps<{ options: readonly ChargeOption[] }>();
const emit = defineEmits<{ pick: [charge: number] }>();
</script>

<template>
  <div class="mb-3" data-testid="charge-choice">
    <div class="mb-1.5 text-xs font-medium text-zinc-300">Charge</div>
    <div
      class="flex rounded-lg bg-white/5 p-0.5 ring-1 ring-white/10"
      role="radiogroup"
      aria-label="Charge"
    >
      <button
        v-for="option in options"
        :key="option.charge"
        type="button"
        role="radio"
        :aria-checked="option.current"
        :aria-label="`Charge ${option.label}`"
        :disabled="!option.current && !option.availability.ok"
        :title="option.availability.ok ? undefined : option.availability.reason"
        :data-charge="option.charge"
        class="flex-1 rounded-md px-2 py-1 text-sm tabular-nums transition disabled:cursor-not-allowed disabled:opacity-30"
        :class="
          option.current
            ? 'bg-zinc-100 font-medium text-zinc-900'
            : 'text-zinc-300 enabled:hover:bg-white/10'
        "
        @click="option.current || emit('pick', option.charge)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>
