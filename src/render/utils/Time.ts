import type * as THREE from "three/webgpu";
import EventEmitter from "./EventEmitter";

export default class Time extends EventEmitter<{ tick: void }> {
  start = Date.now();
  current = this.start;
  elapsed = 0;
  delta = 16;

  private renderer: THREE.WebGPURenderer | null = null;

  // The loop is driven by renderer.setAnimationLoop so the Inspector
  // can wrap each frame and record per-frame stats
  setRenderer(renderer: THREE.WebGPURenderer) {
    this.renderer = renderer;
    this.startTicker();
  }

  private tick = () => {
    const currentTime = Date.now();
    this.delta = currentTime - this.current;
    this.current = currentTime;
    this.elapsed = this.current - this.start;

    this.trigger("tick");
  };

  stopTicker() {
    this.renderer?.setAnimationLoop(null);
  }

  startTicker() {
    if (!this.renderer) {
      return;
    }

    // Avoid a large delta after the loop was paused
    this.current = Date.now();
    this.renderer.setAnimationLoop(this.tick);
  }

  destroy() {
    this.stopTicker();
    this.removeAllListeners();
    this.renderer = null;
  }
}
