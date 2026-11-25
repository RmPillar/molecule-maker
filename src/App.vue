<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";
import { createMolecule } from "./core/molecule";
import { demoFromUrl } from "./dev/demos";
import Experience from "./render/Experience";
import { useInteractionStore } from "./stores/interaction";
import { useMoleculeStore } from "./stores/molecule";
import AtomMenu from "./ui/AtomMenu.vue";
import BondMenu from "./ui/BondMenu.vue";
import ChooseBanner from "./ui/ChooseBanner.vue";
import EmptyState from "./ui/EmptyState.vue";
import FloatingPanel from "./ui/FloatingPanel.vue";
import PopTransition from "./ui/PopTransition.vue";
import TopBar from "./ui/TopBar.vue";
import { useShortcuts } from "./ui/useShortcuts";

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const molecule = useMoleculeStore();
const interaction = useInteractionStore();
let experience: Experience | null = null;
const cleanups: (() => void)[] = [];

useShortcuts();

onMounted(() => {
  if (!canvas.value) {
    return;
  }
  experience = new Experience(canvas.value);
  const { world } = experience;

  // Until the start screen exists (phase 8), begin with a single carbon
  if (molecule.isEmpty) {
    molecule.reset(
      (import.meta.env.DEV && demoFromUrl()) || createMolecule("C"),
    );
  }

  // 3D view → interaction store
  cleanups.push(
    world.picking.on("select", ({ target, x, y }) =>
      interaction.select(target, x, y),
    ),
    world.picking.on("hover", (target) => interaction.hover(target)),
    world.picking.on("drag", () => interaction.dismissMenus()),
  );

  // Stores → 3D view
  cleanups.push(
    watch(
      () => molecule.molecule,
      (next, previous) => {
        const first = previous === undefined;
        world.setMolecule(next, { animate: !first, reframe: first });
      },
      { immediate: true },
    ),
    watch(
      () => interaction.selected,
      (target) => world.view.setSelected(target),
    ),
    watch(
      () => interaction.fragmentPreview,
      (preview) => world.view.setFragmentPreview(preview),
    ),
  );

  void experience.start();
});

onBeforeUnmount(() => {
  cleanups.forEach((cleanup) => cleanup());
  experience?.destroy();
  experience = null;
});
</script>

<template>
  <canvas ref="canvas" class="fixed inset-0 h-full w-full" />
  <TopBar class="fixed inset-x-0 top-0 z-10" />

  <PopTransition>
    <FloatingPanel
      v-if="interaction.state.kind === 'atom'"
      :key="`atom-${interaction.state.atomId}`"
      :x="interaction.state.x"
      :y="interaction.state.y"
    >
      <AtomMenu
        :atom-id="interaction.state.atomId"
        :panel="interaction.state.panel"
      />
    </FloatingPanel>
    <FloatingPanel
      v-else-if="interaction.state.kind === 'bond'"
      :key="`bond-${interaction.state.bondId}`"
      :x="interaction.state.x"
      :y="interaction.state.y"
    >
      <BondMenu :bond-id="interaction.state.bondId" />
    </FloatingPanel>
  </PopTransition>

  <PopTransition>
    <ChooseBanner
      v-if="interaction.state.kind === 'choose'"
      :pieces="interaction.state.fragments.length"
    />
  </PopTransition>

  <PopTransition>
    <EmptyState v-if="molecule.isEmpty" />
  </PopTransition>
</template>
