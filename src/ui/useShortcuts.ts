import { onBeforeUnmount, onMounted } from "vue";
import { useDisplayStore } from "../stores/display";
import { useInteractionStore } from "../stores/interaction";
import { useLibraryStore } from "../stores/library";
import { useFileActions } from "./useFileActions";

/**
 * Global keys: undo/redo, save/open, F to fit the view, Escape to close or
 * cancel, Delete to remove
 */
export function useShortcuts() {
  const interaction = useInteractionStore();
  const files = useFileActions();
  const display = useDisplayStore();
  const library = useLibraryStore();

  function onKeyDown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, [contenteditable]")) {
      return;
    }
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();

    if (mod && key === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        interaction.redo();
      } else {
        interaction.undo();
      }
    } else if (mod && key === "s") {
      event.preventDefault();
      if (event.shiftKey) {
        files.download();
      } else {
        files.saveToLibrary();
      }
    } else if (mod && key === "o") {
      event.preventDefault();
      library.open();
    } else if (mod && key === "y") {
      event.preventDefault();
      interaction.redo();
    } else if (key === "f" && !mod && !event.altKey) {
      display.requestFit();
    } else if (key === "escape") {
      interaction.cancel();
    } else if (key === "delete" || key === "backspace") {
      if (interaction.state.kind === "atom") {
        event.preventDefault();
        interaction.removeAtom();
      } else if (interaction.state.kind === "bond") {
        event.preventDefault();
        interaction.removeBond();
      }
    }
  }

  onMounted(() => window.addEventListener("keydown", onKeyDown));
  onBeforeUnmount(() => window.removeEventListener("keydown", onKeyDown));
}
