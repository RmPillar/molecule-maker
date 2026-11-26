import { watch } from "vue";
import { resolveLayout } from "../chem/layouts";
import { chemClient } from "../chem/services";
import { besideLayout, type Layout } from "../core/layout/layout";
import { layoutSimple } from "../core/layout/simple";
import type { Molecule } from "../core/molecule";
import { bondLengths } from "../render/measure";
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
  let lengthsRequest = 0;
  let first = true;

  /**
   * Bond lengths from the realistic (MMFF94) shape, whatever mode is shown:
   * the simple and stick layouts space atoms evenly, not as they really are.
   * Covalent radii stand in if that shape can't be calculated.
   */
  async function refreshLengths() {
    const token = ++lengthsRequest;
    if (display.measure === "off") {
      world.view.setBondLengths(new Map());
      return;
    }
    const parts = [molecule.molecule, interaction.incoming].filter(
      (part): part is Molecule => part !== null && part.atoms.length > 0,
    );
    const measured = await Promise.all(
      parts.map(async (part) => {
        const shape = await chem.conformer(part).catch(() => null);
        return bondLengths(part, shape ?? layoutSimple(part));
      }),
    );
    if (token === lengthsRequest) {
      world.view.setBondLengths(
        new Map(measured.flatMap((lengths) => [...lengths])),
      );
    }
  }

  async function refresh({ modeChanged = false } = {}) {
    const token = ++request;
    const current = molecule.molecule;
    // While attaching, the picked molecule is shown beside this one
    const incoming = interaction.incoming;
    const target: Molecule = incoming
      ? {
          atoms: [...current.atoms, ...incoming.atoms],
          bonds: [...current.bonds, ...incoming.bonds],
          nextId: incoming.nextId,
        }
      : current;
    const mode = display.mode;
    if (mode === "realistic") {
      display.status = "calculating";
    }

    let failed = false;
    // Switching to stick shows the drawing as the info panel does, rather
    // than turned to match what was on screen
    const shown: Layout =
      modeChanged && mode === "stick" ? new Map() : world.layout;
    const layoutOf = async (part: Molecule, shown: Layout) => {
      try {
        return await resolveLayout(part, mode, shown, chem);
      } catch (error) {
        console.warn(error);
        failed = true;
        return layoutSimple(part);
      }
    };
    let layout = await layoutOf(current, shown);
    if (incoming) {
      layout = besideLayout(layout, await layoutOf(incoming, shown));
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
    const stick = mode === "stick";
    world.show(target, layout, {
      animate: !first,
      reframe: first || replaced,
      duration: modeChanged ? MODE_SWITCH_DURATION : undefined,
      style: stick ? "stick" : "balls",
      // A new drawing is shown face on, as on paper
      front: stick && (first || replaced || modeChanged),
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
      () => interaction.incoming,
      () => void refresh(),
    ),
    watch(
      () => [molecule.molecule, interaction.incoming, display.measure],
      () => void refreshLengths(),
      { immediate: true },
    ),
    watch(
      () => display.measure,
      (mode) => world.view.setMeasureMode(mode),
      { immediate: true },
    ),
    watch(
      () => interaction.attachPreview,
      (preview) => world.view.setAttachPreview(preview),
    ),
    watch(
      () => display.mode,
      () => void refresh({ modeChanged: true }),
    ),
    watch(
      () => display.resolvedTheme,
      (theme, previous) =>
        // Fade on a change; start in the right colours on load
        world.setTheme(theme, { animate: previous !== undefined }),
      { immediate: true },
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
