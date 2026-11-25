import * as THREE from "three/webgpu";

import Debug from "./utils/Debug";
import Sizes from "./utils/Sizes";
import Time from "./utils/Time";
import Camera from "./Camera";
import Renderer from "./Renderer";
import World from "./World";
import Environment from "./Environment";

let instance: Experience | null = null;

declare global {
  interface Window {
    experience?: Experience;
  }
}

// Singleton: subsystems call `new Experience()` to get the shared instance
export default class Experience {
  canvas!: HTMLCanvasElement;
  debug!: Debug;
  sizes!: Sizes;
  time!: Time;
  scene!: THREE.Scene;
  camera!: Camera;
  renderer!: Renderer;
  environment!: Environment;
  world!: World;

  constructor(canvas?: HTMLCanvasElement) {
    if (instance) {
      return instance;
    }
    if (!canvas) {
      throw new Error("Experience must be created with a canvas first");
    }
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- singleton
    instance = this;

    if (import.meta.env.DEV) {
      window.experience = this;
    }

    this.canvas = canvas;

    this.debug = new Debug();
    this.sizes = new Sizes();
    this.time = new Time();
    this.scene = new THREE.Scene();
    this.camera = new Camera();
    this.renderer = new Renderer();
    this.environment = new Environment();
    this.world = new World();

    this.sizes.on("resize", () => this.resize());
    this.time.on("tick", () => this.update());
  }

  // Async because the WebGPU device (or WebGL2 fallback) is acquired lazily
  async start() {
    await this.renderer.init();
    this.time.setRenderer(this.renderer.instance);
  }

  resize() {
    this.camera.resize();
    this.renderer.resize();
  }

  update() {
    this.camera.update();
    this.world.update();
    this.renderer.update();
  }

  destroy() {
    this.time.destroy();
    this.sizes.destroy();
    this.world.destroy();
    this.camera.destroy();
    this.renderer.destroy();
    this.debug.destroy();

    if (window.experience === this) {
      delete window.experience;
    }
    instance = null;
  }
}
