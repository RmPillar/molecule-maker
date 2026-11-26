import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import gsap from "gsap";
import Experience from "./Experience";
import { fitDistance, NO_INSETS, viewOffset, type Insets } from "./framing";

// Extra room around the molecule when fitting, and the closest a fit will go
const FIT_MARGIN = 1.2;
const MIN_FIT_DISTANCE = 6;
// Looking straight down -Z at the XY plane
const FRONT = new THREE.Vector3(0, 0, 1);

// World units are ångströms, so a small molecule spans roughly 2–15 units
export default class Camera {
  private experience = new Experience();
  readonly instance: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  /** Screen edges covered by UI; the molecule is framed in what's left */
  private insets: Insets = NO_INSETS;
  /** Current (animated) view offset in CSS pixels */
  private offset = { x: 0, y: 0 };
  /** The camera's move from `fit`, while it runs */
  private move: gsap.core.Tween | null = null;

  constructor() {
    const { sizes, scene, canvas } = this.experience;

    this.instance = new THREE.PerspectiveCamera(
      45,
      sizes.aspectRatio,
      0.1,
      200,
    );
    // Slightly above and to the side, so substituents pointing out of the
    // drawing plane don't hide behind the atom they're attached to
    this.instance.position.set(2.5, 2.5, 9.4);
    scene.add(this.instance);

    this.controls = new OrbitControls(this.instance, canvas);
    this.controls.enableDamping = true;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 60;
  }

  /**
   * Moves the camera along its current line of sight so a sphere of `radius`
   * around the molecule's centre fits the uncovered part of the view. Only
   * zooms out unless `zoomIn`; `recenter` also undoes any panning, and
   * `front` swings round to look straight at the XY plane (a flat drawing).
   */
  fit(
    radius: number,
    { zoomIn = false, animate = true, recenter = false, front = false } = {},
  ) {
    const { width, height } = this.experience.sizes;
    const distance = THREE.MathUtils.clamp(
      fitDistance(radius, {
        fov: this.instance.fov,
        width,
        height,
        insets: this.insets,
        margin: FIT_MARGIN,
      }),
      MIN_FIT_DISTANCE,
      this.controls.maxDistance,
    );

    const startTarget = this.controls.target.clone();
    const endTarget = recenter ? new THREE.Vector3() : startTarget.clone();
    const offset = this.instance.position.clone().sub(startTarget);
    const startLength = offset.length();
    const keepDistance = !recenter && !zoomIn && distance <= startLength;
    if (keepDistance && !front) {
      return;
    }
    const endLength = keepDistance ? startLength : distance;
    const startDirection = offset.normalize();
    const endDirection = front ? FRONT : startDirection;

    // Turn about the target rather than cutting across, so the camera
    // never passes through the molecule
    const turn = new THREE.Quaternion().setFromUnitVectors(
      startDirection,
      endDirection,
    );
    const step = new THREE.Quaternion();
    const progress = { t: 0 };
    const apply = () => {
      const { t } = progress;
      step.identity().slerp(turn, t);
      this.controls.target.lerpVectors(startTarget, endTarget, t);
      this.instance.position
        .copy(startDirection)
        .applyQuaternion(step)
        .multiplyScalar(THREE.MathUtils.lerp(startLength, endLength, t))
        .add(this.controls.target);
    };

    if (this.move) {
      this.move.kill();
    }
    this.move = gsap.to(progress, {
      t: 1,
      duration: animate ? 0.6 : 0,
      ease: "power2.inOut",
      onUpdate: apply,
      onComplete: () => {
        this.move = null;
      },
    });
    if (!animate) {
      apply();
    }
  }

  /** Frames the molecule in the part of the canvas the UI doesn't cover */
  setInsets(insets: Insets, { animate = true } = {}) {
    this.insets = insets;
    gsap.killTweensOf(this.offset);
    gsap.to(this.offset, {
      ...viewOffset(insets),
      duration: animate ? 0.4 : 0,
      ease: "power2.out",
      onUpdate: () => this.applyOffset(),
    });
  }

  private applyOffset() {
    const { width, height } = this.experience.sizes;
    if (Math.abs(this.offset.x) < 0.01 && Math.abs(this.offset.y) < 0.01) {
      this.instance.clearViewOffset();
    } else {
      this.instance.setViewOffset(
        width,
        height,
        this.offset.x,
        this.offset.y,
        width,
        height,
      );
    }
    this.instance.updateProjectionMatrix();
  }

  resize() {
    this.instance.aspect = this.experience.sizes.aspectRatio;
    this.applyOffset();
  }

  update() {
    this.controls.update();
  }

  destroy() {
    this.move?.kill();
    gsap.killTweensOf(this.offset);
    this.controls.dispose();
    this.experience.scene.remove(this.instance);
  }
}
