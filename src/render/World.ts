import { layoutSimple } from "../core/layout/simple";
import type { AtomId, Molecule } from "../core/molecule";
import Experience from "./Experience";
import MoleculeView from "./MoleculeView";
import Picking from "./Picking";

export default class World {
  private experience = new Experience();
  readonly view = new MoleculeView();
  readonly picking: Picking;

  constructor() {
    this.experience.scene.add(this.view.group);

    this.picking = new Picking(this.view);
    this.picking.on("hover", (target) => this.view.setHovered(target));
  }

  /**
   * Shows a molecule. `reframe` fits the camera to it (zooming in if needed);
   * otherwise the camera only zooms out when the molecule outgrows the view.
   */
  setMolecule(molecule: Molecule, { animate = true, reframe = false } = {}) {
    const layout = layoutSimple(molecule);
    this.view.sync(molecule, layout, { animate });
    this.experience.camera.fit(this.view.boundingRadius(layout), {
      zoomIn: reframe,
      animate,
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
    this.view.update();
  }

  destroy() {
    this.picking.destroy();
    this.experience.scene.remove(this.view.group);
    this.view.dispose();
  }
}
