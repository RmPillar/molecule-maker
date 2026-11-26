import * as THREE from "three/webgpu";
import Experience from "./Experience";

export default class Renderer {
  private experience = new Experience();
  readonly instance: THREE.WebGPURenderer;
  private ready = false;

  constructor() {
    const { canvas, sizes, debug } = this.experience;

    this.instance = new THREE.WebGPURenderer({ canvas, antialias: true });
    this.instance.setSize(sizes.width, sizes.height);
    this.instance.setPixelRatio(sizes.pixelRatio);

    // Must be attached before init so the Inspector UI mounts
    debug.setRenderer(this.instance);
  }

  setBackground(color: THREE.Color) {
    this.instance.setClearColor(color);
  }

  async init() {
    await this.instance.init();
    this.ready = true;
  }

  resize() {
    const { sizes } = this.experience;

    this.instance.setSize(sizes.width, sizes.height);
    this.instance.setPixelRatio(sizes.pixelRatio);
  }

  update() {
    if (!this.ready) {
      return;
    }

    this.instance.render(
      this.experience.scene,
      this.experience.camera.instance,
    );
  }

  destroy() {
    this.instance.dispose();
  }
}
