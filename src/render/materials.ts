import * as THREE from "three/webgpu";
import {
  color,
  dot,
  mix,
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
const REMOVAL_COLOR = 0xef4444;

/** One tint per piece when choosing which side to keep (avoids red and blue) */
export const FRAGMENT_COLORS = [0x22c55e, 0xf59e0b, 0xa855f7, 0x06b6d4];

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

/** How a piece looks while the user chooses which one to keep */
export type FragmentState = "normal" | "active" | "dimmed";

/** Element colour washed with `tint`; active pieces glow, dimmed ones fade */
function tintedMaterial(hex: number, tint: number, state: FragmentState) {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.4 });
  const washed = mix(color(hex), color(tint), 0.55);
  material.colorNode = state === "dimmed" ? washed.mul(0.3) : washed;
  material.emissiveNode =
    state === "active"
      ? color(tint).mul(
          fresnel(2)
            .mul(1.4)
            .add(sin(time.mul(6)).mul(0.1).add(0.35)),
        )
      : color(tint).mul(fresnel(3).mul(state === "dimmed" ? 0.15 : 0.5));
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
  readonly removalBond = tintedMaterial(BOND_COLOR, REMOVAL_COLOR, "normal");
  private variants = new Map<string, THREE.Material>();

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

  fragmentAtom(element: ElementSymbol, fragment: number, state: FragmentState) {
    return cached(this.variants, `atom:${element}:${fragment}:${state}`, () =>
      tintedMaterial(ELEMENTS[element].color, fragmentColor(fragment), state),
    );
  }

  fragmentBond(fragment: number, state: FragmentState) {
    return cached(this.variants, `bond:${fragment}:${state}`, () =>
      tintedMaterial(BOND_COLOR, fragmentColor(fragment), state),
    );
  }

  removalAtom(element: ElementSymbol) {
    return cached(this.variants, `removal:${element}`, () =>
      tintedMaterial(ELEMENTS[element].color, REMOVAL_COLOR, "normal"),
    );
  }

  dispose() {
    for (const material of [
      ...this.atoms.values(),
      ...this.atomHighlights.values(),
      ...this.variants.values(),
      this.bond,
      this.bondHighlight,
      this.removalBond,
    ]) {
      material.dispose();
    }
  }
}

const fragmentColor = (index: number) =>
  FRAGMENT_COLORS[index % FRAGMENT_COLORS.length]!;

function cached<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key);
  if (!value) {
    map.set(key, (value = create()));
  }
  return value;
}
