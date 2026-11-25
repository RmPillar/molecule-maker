<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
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
import InfoPanel from "./ui/InfoPanel.vue";
import PopTransition from "./ui/PopTransition.vue";
import TopBar from "./ui/TopBar.vue";
import { connectScene } from "./ui/useSceneSync";
import { useShortcuts } from "./ui/useShortcuts";

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const molecule = useMoleculeStore();
const interaction = useInteractionStore();
let experience: Experience | null = null;
let disconnect: (() => void) | null = null;

useShortcuts();

onMounted(() => {
  if (!canvas.value) {
    return;
  }
  experience = new Experience(canvas.value);
  // Until the start screen exists (phase 8), begin with a single carbon
  if (molecule.isEmpty) {
    molecule.reset(
      (import.meta.env.DEV && demoFromUrl()) || createMolecule("C"),
    );
  }

  disconnect = connectScene(experience.world);

  void experience.start();
});

onBeforeUnmount(() => {
  disconnect?.();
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

  <PopTransition>
    <InfoPanel v-if="!molecule.isEmpty" />
  </PopTransition>
</template>
