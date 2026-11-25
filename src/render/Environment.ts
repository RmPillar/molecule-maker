import * as THREE from "three/webgpu";
import Experience from "./Experience";

export default class Environment {
  private experience = new Experience();

  constructor() {
    const { scene } = this.experience;

    // Key light from above-front plus a cool sky / warm ground fill, so dark
    // carbon atoms still show their shape
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(3, 5, 6);
    scene.add(key);

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x3f3a36, 1.2));
  }
}
