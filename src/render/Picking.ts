import * as THREE from "three/webgpu";
import Experience from "./Experience";
import { sameTarget, type PickTarget } from "./MoleculeView";
import type MoleculeView from "./MoleculeView";
import EventEmitter from "./utils/EventEmitter";

export interface SelectEvent {
  /** What was clicked, or null for empty space */
  readonly target: PickTarget | null;
  /** Pointer position in client (CSS pixel) coordinates */
  readonly x: number;
  readonly y: number;
}

// A press that moves further than this is an orbit drag, not a click
const CLICK_TOLERANCE = 5;

/** Raycasts the pointer against the molecule for hover and click */
export default class Picking extends EventEmitter<{
  hover: PickTarget | null;
  select: SelectEvent;
}> {
  private experience = new Experience();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private hovered: PickTarget | null = null;
  private pressedAt: { x: number; y: number } | null = null;

  constructor(private view: MoleculeView) {
    super();

    const { canvas } = this.experience;
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointerleave", this.onLeave);
  }

  pick(clientX: number, clientY: number): PickTarget | null {
    const rect = this.experience.canvas.getBoundingClientRect();
    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.experience.camera.instance);

    const hit = this.raycaster
      .intersectObjects(this.view.pickables(), false)
      .find((intersection) => intersection.object.userData.target);
    return (hit?.object.userData.target as PickTarget | undefined) ?? null;
  }

  private onMove = (event: PointerEvent) => {
    // Don't flicker highlights while orbiting
    if (event.buttons !== 0) {
      return;
    }
    this.setHovered(this.pick(event.clientX, event.clientY));
  };

  private onDown = (event: PointerEvent) => {
    if (event.button === 0) {
      this.pressedAt = { x: event.clientX, y: event.clientY };
    }
  };

  private onUp = (event: PointerEvent) => {
    const pressedAt = this.pressedAt;
    this.pressedAt = null;
    if (
      event.button !== 0 ||
      !pressedAt ||
      Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) >
        CLICK_TOLERANCE
    ) {
      return;
    }

    const target = this.pick(event.clientX, event.clientY);
    this.setHovered(target);
    this.trigger("select", { target, x: event.clientX, y: event.clientY });
  };

  private onLeave = () => {
    this.setHovered(null);
  };

  private setHovered(target: PickTarget | null) {
    if (sameTarget(target, this.hovered)) {
      return;
    }
    this.hovered = target;
    this.experience.canvas.style.cursor = target ? "pointer" : "";
    this.trigger("hover", target);
  }

  destroy() {
    const { canvas } = this.experience;
    canvas.removeEventListener("pointermove", this.onMove);
    canvas.removeEventListener("pointerdown", this.onDown);
    canvas.removeEventListener("pointerup", this.onUp);
    canvas.removeEventListener("pointerleave", this.onLeave);
    this.removeAllListeners();
  }
}
