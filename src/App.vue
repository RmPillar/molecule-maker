<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";
import { createMolecule } from "./core/molecule";
import { demoFromUrl } from "./dev/demos";
import Experience from "./render/Experience";
import { useMoleculeStore } from "./stores/molecule";
import TopBar from "./ui/TopBar.vue";

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const store = useMoleculeStore();
let experience: Experience | null = null;
let stopWatching: (() => void) | null = null;

onMounted(() => {
  if (!canvas.value) {
    return;
  }
  experience = new Experience(canvas.value);
  const world = experience.world;

  // Until the start screen exists (phase 8), begin with a single carbon
  if (store.isEmpty) {
    store.reset((import.meta.env.DEV && demoFromUrl()) || createMolecule("C"));
  }

  stopWatching = watch(
    () => store.molecule,
    (molecule, previous) => {
      const first = previous === undefined;
      world.setMolecule(molecule, { animate: !first, reframe: first });
    },
    { immediate: true },
  );

  void experience.start();
});

onBeforeUnmount(() => {
  stopWatching?.();
  experience?.destroy();
  experience = null;
});
</script>

<template>
  <canvas ref="canvas" class="fixed inset-0 h-full w-full" />
  <div class="pointer-events-none fixed inset-0">
    <TopBar class="pointer-events-auto" />
  </div>
</template>
