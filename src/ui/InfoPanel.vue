<script setup lang="ts">
import gsap from "gsap";
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";
import { useDisplayStore } from "../stores/display";
import { useInfoStore } from "../stores/info";
import { useLookupStore } from "../stores/lookup";
import FormulaText from "./FormulaText.vue";
import StructureDrawing from "./StructureDrawing.vue";

const info = useInfoStore();
const display = useDisplayStore();
const lookup = useLookupStore();

// The details (empty slots and PubChem) animate their height when results
// arrive and when the panel is collapsed. The panel stops growing at the
// space available; past that the details scroll under the fixed header.
const RESIZE_DURATION = 0.3;
/** How much larger than OpenChemLib's natural size the diagram is drawn */
const DIAGRAM_SCALE = 1.8;
const details = useTemplateRef<HTMLElement>("details");
const detailsContent = useTemplateRef<HTMLElement>("detailsContent");
let sized = false;

// Each new compound's description starts from the top
watch(
  () => (lookup.state.status === "found" ? lookup.state.compound.cid : null),
  () => details.value?.scrollTo({ top: 0 }),
);

function resizeDetails() {
  if (!details.value || !detailsContent.value) {
    return;
  }
  const open = display.infoOpen;
  const target = {
    height: open ? detailsContent.value.offsetHeight : 0,
    // autoAlpha also hides the collapsed details from tabbing and readers
    autoAlpha: open ? 1 : 0,
  };
  if (!sized) {
    sized = true;
    gsap.set(details.value, target);
  } else {
    // No scrollbar flashing up while the height is still catching up
    gsap.to(details.value, {
      ...target,
      duration: RESIZE_DURATION,
      ease: "power2.out",
      overwrite: "auto",
      onStart: () => details.value?.style.setProperty("overflow-y", "hidden"),
      onComplete: () => details.value?.style.removeProperty("overflow-y"),
    });
  }
}

const observer = new ResizeObserver(resizeDetails);
watch(() => display.infoOpen, resizeDetails);
onMounted(() => observer.observe(detailsContent.value!));
onBeforeUnmount(() => {
  observer.disconnect();
  if (details.value) {
    gsap.killTweensOf(details.value);
  }
});
</script>

<template>
  <section
    class="flex max-h-[min(400px,calc(100vh-6rem))] panel-border flex-col rounded-xl pb-4 bg-zinc-900 text-zinc-100"
    aria-label="Molecule information"
    data-testid="info-panel"
  >
    <div class="flex shrink-0 flex-col px-4 pt-4">
      <div class="flex items-start gap-3">
        <h2
          v-if="info.displayName"
          class="min-w-0 flex-1 text-lg leading-snug font-semibold wrap-break-word"
          data-testid="display-name"
        >
          {{ info.displayName }}
        </h2>
        <h2
          v-else-if="info.name"
          class="min-w-0 flex-1 text-lg leading-snug font-semibold wrap-break-word"
          data-testid="molecule-name"
        >
          {{ info.name }}
        </h2>
        <!-- No name to give: the formula stands in, and leaves the row below -->
        <h2
          v-else
          class="min-w-0 flex-1 text-lg leading-snug font-semibold tabular-nums"
          title="No name found. The built-in namer covers chains and single rings with common functional groups, and PubChem doesn't know this molecule."
          data-testid="formula"
        >
          <FormulaText />
        </h2>
        <span
          v-if="lookup.state.status === 'found'"
          class="mt-0.5 shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-emerald-300 ring-1 ring-emerald-400/30"
          data-testid="known-compound"
        >
          Known compound
        </span>
        <button
          type="button"
          class="-mt-0.5 -mr-1.5 shrink-0 rounded-md p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          :aria-expanded="display.infoOpen"
          aria-controls="info-details"
          :aria-label="display.infoOpen ? 'Hide details' : 'Show details'"
          :title="display.infoOpen ? 'Hide details' : 'Show details'"
          data-testid="info-toggle"
          @click="display.setInfoOpen(!display.infoOpen)"
        >
          <svg
            viewBox="0 0 20 20"
            class="h-4 w-4 transition-transform duration-300"
            :class="{ 'rotate-180': !display.infoOpen }"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m5 8 5 5 5-5" />
          </svg>
        </button>
      </div>
      <!-- The systematic name, beneath the friendlier one leading -->
      <p
        v-if="info.displayName && info.name"
        class="text-sm leading-snug text-zinc-400 wrap-break-word"
        data-testid="molecule-name"
      >
        {{ info.name }}
      </p>
      <p v-if="info.nameFromPubChem" class="text-xs text-zinc-500">
        IUPAC name from PubChem{{
          lookup.state.status === "found" && lookup.state.ignoringStereo
            ? ", without stereo"
            : ""
        }}
      </p>

      <div class="mt-2 flex items-baseline gap-5 text-sm">
        <dl class="flex gap-5">
          <div v-if="info.displayName || info.name">
            <dt class="sr-only">Formula</dt>
            <dd class="font-medium tabular-nums" data-testid="formula">
              <FormulaText />
            </dd>
          </div>
          <div>
            <dt class="sr-only">Molar mass</dt>
            <dd class="text-zinc-400 tabular-nums">
              {{ info.mass.toFixed(2) }} g/mol
            </dd>
          </div>
        </dl>
        <a
          v-if="lookup.state.status === 'found'"
          :href="lookup.state.compound.pageUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="ml-auto shrink-0 text-xs text-sky-300 hover:text-sky-200 hover:underline"
          data-testid="pubchem-link"
        >
          View on PubChem ↗
        </a>
      </div>
    </div>

    <!-- Shrinks to fit the panel's max height, then scrolls; the panel's
         bottom padding stays outside, so text clips above the edge -->
    <div
      id="info-details"
      ref="details"
      class="min-h-0 overflow-y-auto overscroll-contain"
      data-testid="info-details"
    >
      <!-- flow-root keeps child margins inside, so the measured height is right -->
      <div ref="detailsContent" class="flow-root px-4">
        <!-- Our own 2D drawing, scaled up to fill the space but kept in proportion -->
        <div
          v-if="info.diagram"
          class="mt-3 flex h-36 items-center justify-center rounded-lg bg-white/5 p-2 text-zinc-100"
          role="img"
          :aria-label="`Structure diagram of ${info.displayName ?? info.name ?? 'the molecule'}`"
          data-testid="structure-diagram"
        >
          <StructureDrawing :diagram="info.diagram" :scale="DIAGRAM_SCALE" />
        </div>

        <p v-if="info.emptySlots > 0" class="mt-2 text-xs text-zinc-500">
          {{ info.emptySlots }} empty
          {{ info.emptySlots === 1 ? "slot is" : "slots are" }}
          counted as hydrogen
        </p>

        <!-- Hidden rather than removed, so the live region keeps announcing -->
        <div
          v-show="
            lookup.state.status !== 'found' || lookup.state.compound.description
          "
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
            <template v-if="lookup.state.compound.description">
              <p
                class="leading-relaxed text-zinc-300"
                data-testid="compound-description"
              >
                {{ lookup.state.compound.description.text }}
              </p>
              <div class="mt-1 text-xs text-zinc-500">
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

          <p
            v-else-if="lookup.state.status === 'not-found'"
            class="text-zinc-400"
          >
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
      </div>
    </div>
  </section>
</template>
