<script setup lang="ts">
import {
  chargeLabel,
  ELEMENT_ORDER,
  ELEMENTS,
  type ElementSymbol,
} from "../core/elements";
import { useElementColor } from "./useElementColor";

/**
 * Ions and atoms that can be added on their own beside the molecule, e.g.
 * a sodium ion to go with an ethanoate to make a salt.
 */
const emit = defineEmits<{ pick: [element: ElementSymbol, charge: number] }>();
const swatch = useElementColor();

const IONS: readonly { element: ElementSymbol; charge: number }[] = [
  { element: "Na", charge: 1 },
  { element: "K", charge: 1 },
  { element: "Mg", charge: 2 },
  { element: "Ca", charge: 2 },
  { element: "F", charge: -1 },
  { element: "Cl", charge: -1 },
  { element: "Br", charge: -1 },
  { element: "I", charge: -1 },
];
const options = [
  ...IONS,
  ...ELEMENT_ORDER.map((element) => ({ element, charge: 0 })),
].map(({ element, charge }) => {
  const { name } = ELEMENTS[element];
  const label = chargeLabel(charge);
  return {
    element,
    charge,
    label,
    name: charge === 0 ? name : `${name} ion (${element}${label})`,
  };
});
</script>

<template>
  <div class="flex flex-wrap gap-1" data-testid="separate-atoms">
    <button
      v-for="option in options"
      :key="`${option.element}${option.charge}`"
      type="button"
      class="group rounded-lg p-1 transition hover:bg-white/10"
      :title="option.name"
      :aria-label="`Add ${option.name.toLowerCase()}`"
      :data-element="option.element"
      :data-charge="option.charge"
      @click="emit('pick', option.element, option.charge)"
    >
      <span
        class="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ring-1 ring-white/15 transition group-hover:scale-110"
        :style="swatch(option.element)"
      >
        {{ option.element
        }}<sup v-if="option.label" class="text-[0.6rem]">{{
          option.label
        }}</sup>
      </span>
    </button>
  </div>
</template>
