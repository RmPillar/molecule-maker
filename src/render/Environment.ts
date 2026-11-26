import * as THREE from "three/webgpu";
import Experience from "./Experience";

export default class Environment {
  private experience = new Experience();

  constructor() {
    const { scene, camera } = this.experience;

    // Key light from above-front plus a cool sky / warm ground fill, so dark
    // carbon atoms still show their shape. The key light rides on the camera
    // (in camera space), so orbiting turns the molecule through the light
    // rather than walking the camera round to its unlit side.
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(2, 3, 0);
    key.target.position.set(0, 0, -10);
    camera.instance.add(key, key.target);

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x3f3a36, 1.2));
  }
}
