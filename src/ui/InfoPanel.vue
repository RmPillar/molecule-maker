<script setup lang="ts">
import { useInfoStore } from "../stores/info";

const info = useInfoStore();
</script>

<template>
  <section
    class="fixed bottom-4 left-4 z-10 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-zinc-900/90 p-4 text-zinc-100 shadow-2xl shadow-black/50 backdrop-blur"
    aria-label="Molecule information"
    data-testid="info-panel"
  >
    <h2
      v-if="info.name"
      class="text-lg leading-snug font-semibold break-words"
      data-testid="molecule-name"
    >
      {{ info.name }}
    </h2>
    <h2
      v-else
      class="text-lg leading-snug font-semibold text-zinc-400"
      title="The built-in namer covers chains and single rings with common functional groups. Esters, amides, fused rings and some others aren't covered yet."
      data-testid="molecule-name"
    >
      Name not available
    </h2>

    <dl class="mt-2 flex gap-5 text-sm">
      <div>
        <dt class="sr-only">Formula</dt>
        <dd class="font-medium tabular-nums" data-testid="formula">
          <template v-for="part in info.formula" :key="part.symbol">
            {{ part.symbol }}<sub v-if="part.count > 1">{{ part.count }}</sub>
          </template>
        </dd>
      </div>
      <div>
        <dt class="sr-only">Molar mass</dt>
        <dd class="text-zinc-400 tabular-nums">
          {{ info.mass.toFixed(2) }} g/mol
        </dd>
      </div>
    </dl>

    <p v-if="info.emptySlots > 0" class="mt-2 text-xs text-zinc-500">
      {{ info.emptySlots }} empty
      {{ info.emptySlots === 1 ? "slot is" : "slots are" }}
      counted as hydrogen
    </p>
  </section>
</template>
