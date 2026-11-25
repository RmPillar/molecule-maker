import type * as THREE from "three/webgpu";
import { Inspector } from "three/addons/inspector/Inspector.js";

// The Inspector is only created when the URL hash is #debug
export default class Debug {
  readonly active = window.location.hash === "#debug";
  private inspector: Inspector | null = this.active ? new Inspector() : null;

  // Hooks the inspector into the renderer so it can profile frames
  setRenderer(renderer: THREE.WebGPURenderer) {
    if (this.inspector) {
      renderer.inspector = this.inspector;
    }
  }

  addFolder(name: string, { closed = false } = {}) {
    const folder = this.inspector?.createParameters(name);

    if (closed) {
      folder?.close();
    }

    return folder;
  }

  destroy() {
    this.inspector?.domElement.remove();
    this.inspector = null;
  }
}
