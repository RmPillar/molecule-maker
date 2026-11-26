<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  useTemplateRef,
  watch,
  watchEffect,
} from "vue";
import { insetsFor } from "./render/framing";
import { THEME_FADE_SECONDS } from "./theme";
import { demoFromUrl } from "./dev/demos";
import Experience from "./render/Experience";
import { useDisplayStore } from "./stores/display";
import { useInteractionStore } from "./stores/interaction";
import { useLibraryStore } from "./stores/library";
import { useMoleculeStore } from "./stores/molecule";
import { useSavedStore } from "./stores/saved";
import { useSessionStore } from "./stores/session";
import AtomMenu from "./ui/AtomMenu.vue";
import BondMenu from "./ui/BondMenu.vue";
import ChooseBanner from "./ui/ChooseBanner.vue";
import DialogTransition from "./ui/DialogTransition.vue";
import LibraryDialog from "./ui/LibraryDialog.vue";
import SaveDialog from "./ui/SaveDialog.vue";
import UnsavedDialog from "./ui/UnsavedDialog.vue";
import StartScreen from "./ui/StartScreen.vue";
import ToolBar from "./ui/ToolBar.vue";
import ToastHost from "./ui/ToastHost.vue";
import FloatingPanel from "./ui/FloatingPanel.vue";
import InfoPanel from "./ui/InfoPanel.vue";
import PopTransition from "./ui/PopTransition.vue";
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
const saved = useSavedStore();
const session = useSessionStore();

// Restore before the first render, so the start screen never flashes up
// ahead of a saved molecule. A ?demo=… URL (development only) wins.
const demo = import.meta.env.DEV ? demoFromUrl() : undefined;
restoreSession({ molecule: !demo });
if (demo) {
  molecule.reset(demo);
  useSessionStore().track({ kind: "new" });
}

useShortcuts();

// The page (outside the canvas) follows the theme too
const display = useDisplayStore();
watchEffect(() => {
  document.documentElement.dataset.theme = display.resolvedTheme;
});
// Colours cross-fade while the theme changes (not on load)
let themeFade: ReturnType<typeof setTimeout> | undefined;
watch(
  () => display.resolvedTheme,
  () => {
    const root = document.documentElement;
    root.classList.add("theme-changing");
    clearTimeout(themeFade);
    themeFade = setTimeout(
      () => root.classList.remove("theme-changing"),
      THEME_FADE_SECONDS * 1000 + 50,
    );
  },
  { flush: "sync" },
);

// Frame the molecule in the space the toolbar and info panel leave free
const toolbar = useTemplateRef<InstanceType<typeof ToolBar>>("toolbar");
const infoPanel = useTemplateRef<InstanceType<typeof InfoPanel>>("infoPanel");
const toolbarRect = useElementRect(
  computed(() => toolbar.value?.$el as HTMLElement | undefined),
);
const panelRect = useElementRect(
  computed(() => infoPanel.value?.$el as HTMLElement | undefined),
);
const insets = () =>
  insetsFor(
    { width: window.innerWidth, height: window.innerHeight },
    toolbarRect.value,
    panelRect.value,
  );
// Slide the view when the panel changes size, but not when it first appears
// with a molecule: that molecule should start in its final place
watch([toolbarRect, panelRect], (_, [, previousPanel]) =>
  experience?.world.setInsets(insets(), {
    animate: previousPanel !== null && panelRect.value !== null,
  }),
);
// Banners sit below the toolbar with the same gap as above it (top-4)
const TOOLBAR_GAP = 16;
const bannerStyle = computed(() => ({
  top: `${(toolbarRect.value?.bottom ?? 0) + TOOLBAR_GAP}px`,
}));
// The start screen fills the space below the toolbar; its own padding gives
// the same gap above and below it
const startScreenStyle = computed(() => ({
  top: `${toolbarRect.value?.bottom ?? 0}px`,
}));

// The info panel matches the toolbar's width
const panelWidth = computed(() =>
  toolbarRect.value ? `${toolbarRect.value.width}px` : undefined,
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
      key="choose"
      :style="bannerStyle"
      :message="`Removing this atom splits the molecule into ${interaction.state.fragments.length} pieces. Click the one to keep.`"
    />
    <ChooseBanner
      v-else-if="interaction.state.kind === 'attach'"
      key="attach"
      :style="bannerStyle"
      message="Click the atom on the new molecule that should bond on."
    />
    <ChooseBanner
      v-else-if="interaction.state.kind === 'connect'"
      key="connect"
      :style="bannerStyle"
      message="Click the atom to bond to. Atoms that can take the bond light up."
    />
  </PopTransition>

  <PopTransition>
    <StartScreen v-if="molecule.isEmpty" :style="startScreenStyle" />
  </PopTransition>

  <DialogTransition>
    <LibraryDialog v-if="library.isOpen" />
  </DialogTransition>

  <DialogTransition>
    <UnsavedDialog v-if="session.asking" />
  </DialogTransition>

  <DialogTransition>
    <SaveDialog v-if="saved.editor" :key="saved.editor.kind" />
  </DialogTransition>

  <ToastHost />

  <PopTransition>
    <InfoPanel
      v-if="!molecule.isEmpty"
      ref="infoPanel"
      class="fixed bottom-4 left-4 z-10 w-96 max-w-[calc(100vw-2rem)]"
      :style="{ width: panelWidth }"
    />
  </PopTransition>

  <!-- Centred with margins, not a transform, so its measured rect is right -->
  <ToolBar ref="toolbar" class="fixed inset-x-0 top-4 z-20 mx-auto w-fit" />
</template>
