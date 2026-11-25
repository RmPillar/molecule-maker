<script setup lang="ts">
import { ref, watch } from "vue";
import { useInfoStore } from "../stores/info";
import { useLookupStore } from "../stores/lookup";

const info = useInfoStore();
const lookup = useLookupStore();

// Long descriptions start collapsed for each new compound
const expanded = ref(false);
watch(
  () => (lookup.state.status === "found" ? lookup.state.compound.cid : null),
  () => (expanded.value = false),
);
</script>

<template>
  <section
    class="fixed bottom-4 left-4 z-10 flex max-h-[calc(100vh-6rem)] w-96 max-w-[calc(100vw-2rem)] flex-col overflow-y-auto rounded-xl border border-white/10 bg-zinc-900/90 p-4 text-zinc-100 shadow-2xl shadow-black/50 backdrop-blur"
    aria-label="Molecule information"
    data-testid="info-panel"
  >
    <h2
      v-if="info.name"
      class="text-lg leading-snug font-semibold wrap-break-word"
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
    <p v-if="info.nameFromPubChem" class="text-xs text-zinc-500">
      IUPAC name from PubChem
    </p>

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

    <div
      class="mt-3 border-t border-white/10 pt-3 text-sm"
      role="status"
      aria-live="polite"
      data-testid="lookup"
    >
      <p
        v-if="lookup.state.status === 'loading'"
        class="flex items-center gap-2 text-zinc-400"
      >
        <span
          class="h-3 w-3 animate-spin rounded-full border-2 border-zinc-600 border-t-zinc-300"
          aria-hidden="true"
        />
        Looking up on PubChem…
      </p>

      <template v-else-if="lookup.state.status === 'found'">
        <div class="flex gap-3">
          <img
            :src="lookup.state.compound.imageUrl"
            :alt="`2D structure of ${lookup.state.compound.title}`"
            class="h-24 w-24 shrink-0 rounded-lg bg-[#f5f5f5] object-contain"
            loading="lazy"
          />
          <div class="min-w-0">
            <span
              class="inline-block rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-400/30"
            >
              Known compound
            </span>
            <p
              class="mt-1 font-medium wrap-break-word"
              data-testid="compound-title"
            >
              {{ lookup.state.compound.title }}
            </p>
            <a
              :href="lookup.state.compound.pageUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-xs text-sky-300 hover:text-sky-200 hover:underline"
            >
              View on PubChem ↗
            </a>
          </div>
        </div>

        <template v-if="lookup.state.compound.description">
          <p
            class="mt-3 leading-relaxed text-zinc-300"
            :class="{ 'line-clamp-4': !expanded }"
            data-testid="compound-description"
          >
            {{ lookup.state.compound.description.text }}
          </p>
          <div class="mt-1 flex items-center gap-3 text-xs text-zinc-500">
            <button
              type="button"
              class="text-zinc-400 hover:text-zinc-200"
              @click="expanded = !expanded"
            >
              {{ expanded ? "Show less" : "Show more" }}
            </button>
            <span class="truncate">
              Source:
              <a
                v-if="lookup.state.compound.description.url"
                :href="lookup.state.compound.description.url"
                target="_blank"
                rel="noopener noreferrer"
                class="hover:text-zinc-300 hover:underline"
                >{{ lookup.state.compound.description.source }}</a
              >
              <template v-else>{{
                lookup.state.compound.description.source
              }}</template>
            </span>
          </div>
        </template>
      </template>

      <p v-else-if="lookup.state.status === 'not-found'" class="text-zinc-400">
        Not in PubChem. This may be a molecule nobody has catalogued yet.
      </p>

      <p
        v-else-if="lookup.state.status === 'error'"
        class="flex items-center gap-3 text-amber-300"
      >
        {{ lookup.state.message }}
        <button
          type="button"
          class="rounded-md px-2 py-0.5 text-zinc-200 ring-1 ring-white/15 hover:bg-white/10"
          @click="lookup.retry()"
        >
          Retry
        </button>
      </p>
    </div>
  </section>
</template>
