import * as THREE from "three/webgpu";
import {
  color,
  dot,
  float,
  normalView,
  positionViewDirection,
  pow,
  sin,
  time,
} from "three/tsl";
import { ELEMENTS, type ElementSymbol } from "../core/elements";

/** Ball radius for an element: hydrogen clearly small, halogens clearly large */
export function displayRadius(element: ElementSymbol): number {
  return 0.12 + 0.35 * ELEMENTS[element].covalentRadius;
}

const BOND_COLOR = 0x9ca3af;
const RIM_COLOR = 0x6b7280;
const HIGHLIGHT_COLOR = 0x60a5fa;

// Edge-on glow: 0 facing the camera, 1 at the silhouette
const fresnel = (power: number) =>
  pow(float(1).sub(dot(normalView, positionViewDirection).abs()), power);

function baseMaterial(hex: number) {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.35 });
  material.colorNode = color(hex);
  // A soft rim keeps near-black carbon readable against the dark background
  material.emissiveNode = color(RIM_COLOR).mul(fresnel(3)).mul(0.6);
  return material;
}

function highlightMaterial(hex: number) {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.35 });
  material.colorNode = color(hex);
  const pulse = sin(time.mul(6)).mul(0.1).add(0.3);
  material.emissiveNode = color(HIGHLIGHT_COLOR).mul(
    fresnel(2).mul(1.4).add(pulse),
  );
  return material;
}

/**
 * Shared materials: one base and one highlight variant per element plus the
 * bonds. Hovering swaps a mesh's material rather than cloning per mesh.
 */
export class Materials {
  private atoms = new Map<ElementSymbol, THREE.Material>();
  private atomHighlights = new Map<ElementSymbol, THREE.Material>();
  readonly bond = baseMaterial(BOND_COLOR);
  readonly bondHighlight = highlightMaterial(BOND_COLOR);

  atom(element: ElementSymbol): THREE.Material {
    return cached(this.atoms, element, () =>
      baseMaterial(ELEMENTS[element].color),
    );
  }

  atomHighlight(element: ElementSymbol): THREE.Material {
    return cached(this.atomHighlights, element, () =>
      highlightMaterial(ELEMENTS[element].color),
    );
  }

  dispose() {
    for (const material of [
      ...this.atoms.values(),
      ...this.atomHighlights.values(),
      this.bond,
      this.bondHighlight,
    ]) {
      material.dispose();
    }
  }
}

function cached<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key);
  if (!value) {
    map.set(key, (value = create()));
  }
  return value;
}
