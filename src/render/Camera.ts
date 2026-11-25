import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import Experience from "./Experience";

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
    this.instance.position.set(0, 0, 10);
    scene.add(this.instance);

    this.controls = new OrbitControls(this.instance, canvas);
    this.controls.enableDamping = true;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 60;
  }

  resize() {
    this.instance.aspect = this.experience.sizes.aspectRatio;
    this.instance.updateProjectionMatrix();
  }

  update() {
    this.controls.update();
  }

  destroy() {
    this.controls.dispose();
    this.experience.scene.remove(this.instance);
  }
}
