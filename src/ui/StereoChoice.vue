<script setup lang="ts" generic="L extends string">
/**
 * A compact R / S / Not set (or E / Z / Not set) control for a stereocentre
 * or a stereo double bond, with a line saying what's chosen.
 */
defineProps<{
  /** "Stereocentre" or "Double bond" */
  title: string;
  labels: readonly [L, L];
  current: L | null;
}>();
const emit = defineEmits<{ pick: [label: L | null] }>();
</script>

<template>
  <div class="mb-3" data-testid="stereo-choice">
    <div class="mb-1.5 flex items-baseline justify-between gap-2">
      <span class="text-xs font-medium text-zinc-300">{{ title }}</span>
      <span class="text-xs text-zinc-500">
        {{ current ? `Set to ${current}` : "Not set" }}
      </span>
    </div>
    <div
      class="flex rounded-lg bg-white/5 p-0.5 ring-1 ring-white/10"
      role="radiogroup"
      :aria-label="title"
    >
      <button
        v-for="option in [...labels, null]"
        :key="option ?? 'none'"
        type="button"
        role="radio"
        :aria-checked="current === option"
        class="flex-1 rounded-md px-2 py-1 text-sm transition"
        :class="
          current === option
            ? 'bg-zinc-100 font-medium text-zinc-900'
            : 'text-zinc-300 hover:bg-white/10'
        "
        @click="emit('pick', option)"
      >
        {{ option ?? "Not set" }}
      </button>
    </div>
  </div>
</template>
