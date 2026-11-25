import * as THREE from "three/webgpu";
import {
  color,
  float,
  normalView,
  positionViewDirection,
  dot,
  pow,
} from "three/tsl";
import Experience from "./Experience";

// Phase 1 placeholder: a single carbon-coloured atom to prove the
// WebGPU + TSL pipeline. Replaced by MoleculeView in phase 3.
export default class World {
  private experience = new Experience();
  private mesh: THREE.Mesh<
    THREE.SphereGeometry,
    THREE.MeshStandardNodeMaterial
  >;

  constructor() {
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.35 });
    material.colorNode = color(0x2a2a2e);

    // Fresnel rim so a near-black sphere still reads against a dark background
    const fresnel = pow(
      float(1).sub(dot(normalView, positionViewDirection).abs()),
      3,
    );
    material.emissiveNode = color(0x6b7280).mul(fresnel);

    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.7, 48, 32), material);
    this.experience.scene.add(this.mesh);
  }

  update() {}

  destroy() {
    this.experience.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
