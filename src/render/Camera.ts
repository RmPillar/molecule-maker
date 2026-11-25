import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import gsap from "gsap";
import Experience from "./Experience";

// Extra room around the molecule when fitting, and the closest a fit will go
const FIT_MARGIN = 1.2;
const MIN_FIT_DISTANCE = 6;

// World units are ångströms, so a small molecule spans roughly 2–15 units
export default class Camera {
  private experience = new Experience();
  readonly instance: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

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
   * around the orbit target fits the view. Only zooms out unless `zoomIn`.
   */
  fit(radius: number, { zoomIn = false, animate = true } = {}) {
    const vertical = THREE.MathUtils.degToRad(this.instance.fov);
    const horizontal =
      2 * Math.atan(Math.tan(vertical / 2) * this.instance.aspect);
    const needed =
      (radius * FIT_MARGIN) / Math.sin(Math.min(vertical, horizontal) / 2);
    const distance = THREE.MathUtils.clamp(
      needed,
      MIN_FIT_DISTANCE,
      this.controls.maxDistance,
    );

    const offset = this.instance.position.clone().sub(this.controls.target);
    if (distance <= offset.length() && !zoomIn) {
      return;
    }
    const destination = offset.setLength(distance).add(this.controls.target);

    gsap.killTweensOf(this.instance.position);
    gsap.to(this.instance.position, {
      x: destination.x,
      y: destination.y,
      z: destination.z,
      duration: animate ? 0.6 : 0,
      ease: "power2.inOut",
    });
  }

  resize() {
    this.instance.aspect = this.experience.sizes.aspectRatio;
    this.instance.updateProjectionMatrix();
  }

  update() {
    this.controls.update();
  }

  destroy() {
    gsap.killTweensOf(this.instance.position);
    this.controls.dispose();
    this.experience.scene.remove(this.instance);
  }
}
