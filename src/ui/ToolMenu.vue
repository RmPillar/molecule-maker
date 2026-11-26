<script setup lang="ts">
import { useId, useTemplateRef } from "vue";
import type { MenuAction } from "./choice";
import PopTransition from "./PopTransition.vue";
import ToolButton from "./ToolButton.vue";
import { usePopup } from "./usePopup";

/**
 * A toolbar button that drops down a list of actions (e.g. Save). Closes
 * after an action, on Escape, or on a click elsewhere.
 */
defineProps<{
  label: string;
  /** Tooltip text */
  hint: string;
  actions: readonly MenuAction[];
  disabled?: boolean;
}>();

const root = useTemplateRef<HTMLElement>("root");
const open = usePopup(root);
const menuId = useId();

function run(action: MenuAction) {
  open.value = false;
  action.run();
}
</script>

<template>
  <div ref="root">
    <ToolButton
      :label="label"
      :hint="hint"
      :disabled="disabled"
      :quiet="open"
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
            v-if="open && !disabled"
            :id="menuId"
            class="below absolute left-1/2 w-64 -translate-x-1/2 panel-border rounded-2xl bg-zinc-900 p-1.5 text-sm"
            role="menu"
            :aria-label="label"
          >
            <button
              v-for="action in actions"
              :key="action.label"
              type="button"
              role="menuitem"
              class="flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
              @click="run(action)"
            >
              <span class="flex-1">
                <span class="block font-medium text-zinc-100">{{
                  action.label
                }}</span>
                <span
                  v-if="action.hint"
                  class="block text-xs leading-snug text-zinc-400"
                  >{{ action.hint }}</span
                >
              </span>
              <kbd
                v-if="action.shortcut"
                class="mt-0.5 font-sans text-xs text-zinc-500"
                >{{ action.shortcut }}</kbd
              >
            </button>
          </div>
        </PopTransition>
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
