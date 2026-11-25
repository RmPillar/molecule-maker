<script setup lang="ts">
import { useToastStore } from "../stores/toast";
import PopTransition from "./PopTransition.vue";

const toasts = useToastStore();
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
    role="status"
    aria-live="polite"
  >
    <PopTransition mode="out-in">
      <div
        v-if="toasts.toast"
        :key="toasts.toast.id"
        class="pointer-events-auto flex max-w-lg items-center gap-3 rounded-xl border px-4 py-2.5 text-sm shadow-2xl backdrop-blur"
        :class="
          toasts.toast.kind === 'error'
            ? 'border-red-400/30 bg-red-950/90 text-red-100'
            : 'border-white/10 bg-zinc-900/95 text-zinc-100'
        "
        data-testid="toast"
      >
        {{ toasts.toast.message }}
        <button
          type="button"
          class="text-zinc-400 hover:text-zinc-100"
          aria-label="Dismiss"
          @click="toasts.dismiss()"
        >
          ✕
        </button>
      </div>
    </PopTransition>
  </div>
</template>
