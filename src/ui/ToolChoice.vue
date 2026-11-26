<script setup lang="ts" generic="T extends string">
import { onBeforeUnmount, ref, useId, useTemplateRef, watch } from "vue";
import type { Choice } from "./choice";
import PopTransition from "./PopTransition.vue";
import ToolButton from "./ToolButton.vue";

/**
 * A toolbar button that drops down a menu of options to pick one from
 * (display mode, theme). Closes on a pick, Escape or a click elsewhere.
 */
defineProps<{
  label: string;
  /** Tooltip text */
  hint: string;
  options: readonly Choice<T>[];
  modelValue: T;
  /** Hide the tooltip (e.g. while a status shows in its place) */
  quiet?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: T] }>();

const open = ref(false);
const root = useTemplateRef<HTMLElement>("root");
const menuId = useId();

function pick(value: T) {
  emit("update:modelValue", value);
  open.value = false;
}

function onPointerDown(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) {
    open.value = false;
  }
}
function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    open.value = false;
  }
}
watch(open, (isOpen) => {
  if (isOpen) {
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
  } else {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("keydown", onKeyDown);
  }
});
onBeforeUnmount(() => (open.value = false));
</script>

<template>
  <div ref="root">
    <ToolButton
      :label="label"
      :hint="hint"
      :quiet="open || quiet"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="menuId"
      :class="{ 'bg-white/10 text-zinc-50': open }"
      @click="open = !open"
    >
      <slot />

      <template #popup>
        <PopTransition>
          <div
            v-if="open"
            :id="menuId"
            class="below absolute left-1/2 w-72 -translate-x-1/2 panel-border rounded-2xl bg-zinc-900 p-1.5 text-sm"
            role="menu"
            :aria-label="label"
          >
            <button
              v-for="option in options"
              :key="option.value"
              type="button"
              role="menuitemradio"
              :aria-checked="modelValue === option.value"
              class="flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
              @click="pick(option.value)"
            >
              <span
                class="mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full ring-2"
                :class="
                  modelValue === option.value
                    ? 'ring-zinc-100'
                    : 'ring-zinc-600'
                "
                aria-hidden="true"
              >
                <span
                  v-if="modelValue === option.value"
                  class="h-1.5 w-1.5 rounded-full bg-zinc-100"
                />
              </span>
              <span>
                <span class="block font-medium text-zinc-100">{{
                  option.label
                }}</span>
                <span
                  v-if="option.hint"
                  class="block text-xs leading-snug text-zinc-400"
                  >{{ option.hint }}</span
                >
              </span>
            </button>
          </div>
        </PopTransition>

        <slot name="status" :open="open" />
      </template>
    </ToolButton>
  </div>
</template>

<style scoped>
/* Drops down to line up with the toolbar's bottom edge, like the tooltips */
.below {
  top: calc(100% + var(--menu-padding) + var(--panel-border-width) + 0.5rem);
}
</style>
