<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  useTemplateRef,
  watch,
} from "vue";
import { insetsFor } from "./render/framing";
import { demoFromUrl } from "./dev/demos";
import Experience from "./render/Experience";
import { useInteractionStore } from "./stores/interaction";
import { useLibraryStore } from "./stores/library";
import { useMoleculeStore } from "./stores/molecule";
import AtomMenu from "./ui/AtomMenu.vue";
import BondMenu from "./ui/BondMenu.vue";
import ChooseBanner from "./ui/ChooseBanner.vue";
import LibraryDialog from "./ui/LibraryDialog.vue";
import StartScreen from "./ui/StartScreen.vue";
import ToastHost from "./ui/ToastHost.vue";
import FloatingPanel from "./ui/FloatingPanel.vue";
import InfoPanel from "./ui/InfoPanel.vue";
import PopTransition from "./ui/PopTransition.vue";
import TopBar from "./ui/TopBar.vue";
import { connectScene } from "./ui/useSceneSync";
import { useElementRect } from "./ui/useElementRect";
import { restoreSession, usePersistence } from "./ui/usePersistence";
import { useShortcuts } from "./ui/useShortcuts";

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const molecule = useMoleculeStore();
const interaction = useInteractionStore();
let experience: Experience | null = null;
let disconnect: (() => void) | null = null;

const library = useLibraryStore();

// Restore before the first render, so the start screen never flashes up
// ahead of a saved molecule. A ?demo=… URL (development only) wins.
const demo = import.meta.env.DEV ? demoFromUrl() : undefined;
restoreSession({ molecule: !demo });
if (demo) {
  molecule.reset(demo);
}

useShortcuts();

// Frame the molecule in the space the top bar and info panel leave free
const topBar = useTemplateRef<InstanceType<typeof TopBar>>("topBar");
const infoPanel = useTemplateRef<InstanceType<typeof InfoPanel>>("infoPanel");
const topBarRect = useElementRect(
  computed(() => topBar.value?.$el as HTMLElement | undefined),
);
const panelRect = useElementRect(
  computed(() => infoPanel.value?.$el as HTMLElement | undefined),
);
const insets = () =>
  insetsFor(
    { width: window.innerWidth, height: window.innerHeight },
    topBarRect.value,
    panelRect.value,
  );
// Slide the view when the panel changes size, but not when it first appears
// with a molecule: that molecule should start in its final place
watch([topBarRect, panelRect], (_, [, previousPanel]) =>
  experience?.world.setInsets(insets(), {
    animate: previousPanel !== null && panelRect.value !== null,
  }),
);
usePersistence();

onMounted(() => {
  if (!canvas.value) {
    return;
  }
  experience = new Experience(canvas.value);
  experience.world.setInsets(insets(), { animate: false });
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
  <TopBar ref="topBar" class="fixed inset-x-0 top-0 z-20" />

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
    <StartScreen v-if="molecule.isEmpty" />
  </PopTransition>

  <PopTransition>
    <LibraryDialog v-if="library.isOpen" />
  </PopTransition>

  <ToastHost />

  <PopTransition>
    <InfoPanel v-if="!molecule.isEmpty" ref="infoPanel" />
  </PopTransition>
</template>
