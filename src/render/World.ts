import type { Layout } from "../core/layout/layout";
import type { AtomId, Molecule } from "../core/molecule";
import Experience from "./Experience";
import type { Insets } from "./framing";
import type { ResolvedTheme } from "../theme";
import { THEME_FADE_SECONDS } from "../theme";
import { applyTheme, sceneBackground } from "./materials";
import MoleculeView, { type MoleculeStyle } from "./MoleculeView";
import Picking from "./Picking";

export interface ShowOptions {
  animate?: boolean;
  /** Fit the camera to the molecule, zooming in if needed */
  reframe?: boolean;
  /** Seconds for atoms to glide to their new positions */
  duration?: number;
  /** How atoms and bonds are drawn */
  style?: MoleculeStyle;
  /** Turn the camera to face the XY plane (a flat drawing) */
  front?: boolean;
}

export default class World {
  private experience = new Experience();
  readonly view = new MoleculeView();
  readonly picking: Picking;
  /** Target positions of what's currently shown */
  layout: Layout = new Map();
  private insetsKey = "";

  constructor() {
    this.experience.scene.add(this.view.group);
    this.setTheme("light", { animate: false });

    this.picking = new Picking(this.view);
    this.picking.on("hover", (target) => this.view.setHovered(target));
  }

  /**
   * Shows a molecule at the given layout. Unless `reframe` is set, the camera
   * only zooms out when the molecule outgrows the view.
   */
  show(
    molecule: Molecule,
    layout: Layout,
    {
      animate = true,
      reframe = false,
      duration,
      style = "balls",
      front = false,
    }: ShowOptions = {},
  ) {
    // Coming from an empty view there's nothing to move the camera from
    const fromEmpty = this.layout.size === 0;
    this.layout = layout;
    this.view.sync(molecule, layout, { animate, duration, style });
    this.experience.camera.fit(this.view.boundingRadius(layout), {
      zoomIn: reframe,
      animate: animate && !fromEmpty,
      front,
    });
  }

  /** Frames the molecule clear of the UI, zooming out if it no longer fits */
  setInsets(insets: Insets, { animate = true } = {}) {
    // The panel reports every frame while its height animates
    const key = JSON.stringify(insets);
    if (key === this.insetsKey) {
      return;
    }
    this.insetsKey = key;
    const { camera } = this.experience;
    camera.setInsets(insets, { animate });
    camera.fit(this.view.boundingRadius(this.layout), { animate });
  }

  /** Fades the background, atom and bond colours to a theme's */
  setTheme(theme: ResolvedTheme, { animate = true } = {}) {
    applyTheme(theme, animate ? THEME_FADE_SECONDS : 0);
    this.experience.renderer.setBackground(sceneBackground());
  }

  /** Fits the camera to the whole molecule and undoes panning */
  fitView() {
    this.experience.camera.fit(this.view.boundingRadius(this.layout), {
      zoomIn: true,
      recenter: true,
    });
  }

  /** Client (CSS pixel) coordinates of an atom's centre */
  screenPosition(atomId: AtomId): { x: number; y: number } | null {
    const position = this.view.atomPosition(atomId);
    if (!position) {
      return null;
    }
    const projected = position.project(this.experience.camera.instance);
    const rect = this.experience.canvas.getBoundingClientRect();
    return {
      x: rect.left + ((projected.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - projected.y) / 2) * rect.height,
    };
  }

  update() {
    // Follows the background while a theme change fades it
    this.experience.renderer.setBackground(sceneBackground());
    this.view.update(this.experience.camera.instance);
  }

  destroy() {
    this.picking.destroy();
    this.experience.scene.remove(this.view.group);
    this.view.dispose();
  }
}
