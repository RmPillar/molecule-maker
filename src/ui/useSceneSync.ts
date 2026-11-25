import { watch } from "vue";
import { resolveLayout } from "../chem/layouts";
import { chemClient } from "../chem/services";
import { layoutSimple } from "../core/layout/simple";
import type World from "../render/World";
import { useDisplayStore } from "../stores/display";
import { useInteractionStore } from "../stores/interaction";
import { useMoleculeStore } from "../stores/molecule";

const MODE_SWITCH_DURATION = 1.1;
// Load the chemistry worker once the page has settled, so the first switch
// to realistic mode doesn't wait for it
const WARM_UP_DELAY = 1500;

/**
 * Connects the stores to the 3D scene: picking events drive the interaction
 * store, and molecule, display mode and menu state drive what's drawn.
 * Returns a function that disconnects everything.
 */
export function connectScene(world: World): () => void {
  const molecule = useMoleculeStore();
  const interaction = useInteractionStore();
  const display = useDisplayStore();
  const chem = chemClient();

  let request = 0;
  let first = true;

  async function refresh({ modeChanged = false } = {}) {
    const token = ++request;
    const target = molecule.molecule;
    const mode = display.mode;
    if (mode === "realistic") {
      display.status = "calculating";
    }

    let layout;
    let failed = false;
    try {
      layout = await resolveLayout(target, mode, world.layout, chem);
    } catch (error) {
      console.warn(error);
      layout = layoutSimple(target);
      failed = true;
    }
    // A newer edit or mode change has superseded this one
    if (token !== request) {
      return;
    }
    if (mode === "realistic") {
      display.status = failed ? "failed" : "ready";
    }

    // A molecule sharing no atoms with the last one (opened, from the
    // library, or undoing either) gets the camera refitted
    const replaced = !target.atoms.some((atom) => world.layout.has(atom.id));
    world.show(target, layout, {
      animate: !first,
      reframe: first || replaced,
      duration: modeChanged ? MODE_SWITCH_DURATION : undefined,
    });
    first = false;
  }

  const warmUp = window.setTimeout(() => {
    chem.smiles(molecule.molecule).catch(() => {});
  }, WARM_UP_DELAY);

  const stops = [
    world.picking.on("select", ({ target, x, y }) =>
      interaction.select(target, x, y),
    ),
    world.picking.on("hover", (target) => interaction.hover(target)),
    world.picking.on("drag", () => interaction.dismissMenus()),
    watch(
      () => molecule.molecule,
      () => void refresh(),
      { immediate: true },
    ),
    watch(
      () => display.mode,
      () => void refresh({ modeChanged: true }),
    ),
    watch(
      () => display.fitRequests,
      () => world.fitView(),
    ),
    watch(
      () => interaction.selected,
      (target) => world.view.setSelected(target),
    ),
    watch(
      () => interaction.fragmentPreview,
      (preview) => world.view.setFragmentPreview(preview),
    ),
  ];

  return () => {
    window.clearTimeout(warmUp);
    stops.forEach((stop) => stop());
  };
}
