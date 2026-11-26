import * as THREE from "three/webgpu";
import gsap from "gsap";
import type { ElementSymbol } from "../core/elements";
import type { Layout } from "../core/layout/layout";
import type { Vec3 } from "../core/layout/vec";
import {
  neighbours,
  type AtomId,
  type Bond,
  type BondId,
  type Molecule,
} from "../core/molecule";
import {
  sameTarget,
  type AttachPreview,
  type FragmentPreview,
  type PickTarget,
} from "../core/selection";
import { bondCylinders } from "./bondGeometry";
import {
  displayRadius,
  fragmentColor,
  Materials,
  type FragmentState,
  type HighlightState,
  type OutlineState,
} from "./materials";

const MOVE_DURATION = 0.45;
const POP_DURATION = 0.35;

interface AtomVisual {
  readonly mesh: THREE.Mesh;
  readonly element: ElementSymbol;
  /** Animated centre; tweened by GSAP, read every frame */
  readonly position: { x: number; y: number; z: number };
  /** 0 → 1 while popping in, 1 → 0 while being removed */
  readonly grow: { value: number };
  /** Hover/selection amount read by the shader; tweened by GSAP */
  readonly highlight: HighlightState;
}

interface BondVisual {
  readonly bond: Bond;
  readonly group: THREE.Group;
  readonly strands: THREE.Mesh[];
  readonly highlight: HighlightState;
}

const HIGHLIGHT_FADE = 0.18;

const UP = new THREE.Vector3(0, 1, 0);
const sphere = new THREE.SphereGeometry(1, 40, 24);
// Unit cylinder along +Y, centred on the origin
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 20, 1);

/**
 * Keeps sphere and cylinder meshes in step with a molecule and its layout.
 * Bonds are recomputed every frame from the (possibly animating) atoms.
 */
export default class MoleculeView {
  readonly group = new THREE.Group();
  private materials = new Materials();
  private atoms = new Map<AtomId, AtomVisual>();
  private bonds = new Map<BondId, BondVisual>();
  private molecule: Molecule | null = null;
  private hovered: PickTarget | null = null;
  private selected: PickTarget | null = null;
  private preview: FragmentPreview | null = null;
  private attach: AttachPreview | null = null;

  // Scratch objects reused every frame
  private start = new THREE.Vector3();
  private end = new THREE.Vector3();
  private direction = new THREE.Vector3();

  /**
   * Updates meshes to match `molecule` placed at `layout`. `duration`
   * overrides how long existing atoms take to glide (e.g. a mode switch).
   */
  sync(
    molecule: Molecule,
    layout: Layout,
    { animate = true, duration: moveDuration = MOVE_DURATION } = {},
  ) {
    this.molecule = molecule;
    const duration = animate ? moveDuration : 0;

    // Atoms that left shrink away, then are removed
    const present = new Set(molecule.atoms.map((atom) => atom.id));
    for (const [id, visual] of this.atoms) {
      if (!present.has(id)) {
        this.atoms.delete(id);
        this.retire(visual, animate);
      }
    }
    // Only atoms already on screen can be grown out of; otherwise a newly
    // loaded molecule would fly out from one atom in a chain
    const onScreen = new Set(this.atoms.keys());

    for (const atom of molecule.atoms) {
      const target = layout.get(atom.id)!;
      const existing = this.atoms.get(atom.id);

      if (existing && existing.element === atom.element) {
        gsap.killTweensOf(existing.position);
        gsap.to(existing.position, {
          ...target,
          duration,
          ease: "power2.inOut",
        });
        continue;
      }
      // A replaced atom pops in where the old one was
      const replacedAt = existing ? { ...existing.position } : undefined;
      if (existing) {
        this.retire(existing, false);
      }

      // New atoms grow out of an atom they're bonded to, so they appear to
      // "click on" like a Molymod piece
      const origin = animate
        ? (replacedAt ?? this.spawnPoint(molecule, atom.id, onScreen))
        : undefined;
      const visual = this.createAtom(atom.id, atom.element, origin ?? target);
      this.atoms.set(atom.id, visual);

      if (animate) {
        gsap.to(visual.position, { ...target, duration, ease: "power2.out" });
        gsap.to(visual.grow, {
          value: 1,
          duration: POP_DURATION,
          ease: "back.out(2)",
        });
      } else {
        visual.grow.value = 1;
      }
    }

    // Bonds are rebuilt only when they appear or change order
    const bondIds = new Set(molecule.bonds.map((bond) => bond.id));
    for (const [id, visual] of this.bonds) {
      const current = molecule.bonds.find((bond) => bond.id === id);
      if (!bondIds.has(id) || current?.order !== visual.bond.order) {
        this.removeBond(visual);
      }
    }
    for (const bond of molecule.bonds) {
      if (!this.bonds.has(bond.id)) {
        this.bonds.set(bond.id, this.createBond(bond));
      }
    }

    if (this.hovered && !this.exists(this.hovered)) {
      this.hovered = null;
    }
    this.refreshHighlight();
  }

  /** Per-frame: apply animated atom positions and re-fit bonds to them */
  update() {
    for (const visual of this.atoms.values()) {
      this.applyAtom(visual);
    }

    for (const { bond, strands } of this.bonds.values()) {
      const a = this.atoms.get(bond.a);
      const b = this.atoms.get(bond.b);
      if (!a || !b) {
        continue;
      }
      const cylinders = bondCylinders(
        a.position,
        b.position,
        bond.order,
        this.planePoint(bond),
      );
      cylinders.forEach((c, i) => {
        const strand = strands[i]!;
        this.start.set(c.start.x, c.start.y, c.start.z);
        this.end.set(c.end.x, c.end.y, c.end.z);
        this.direction.subVectors(this.end, this.start);
        const length = this.direction.length();

        strand.position.addVectors(this.start, this.end).multiplyScalar(0.5);
        strand.quaternion.setFromUnitVectors(UP, this.direction.normalize());
        // Bonds to a growing atom grow with it
        const grow = Math.min(a.grow.value, b.grow.value);
        strand.scale.set(c.radius * grow, length, c.radius * grow);
      });
    }
  }

  /** Meshes that can be hovered or clicked */
  pickables(): THREE.Object3D[] {
    return [
      ...[...this.atoms.values()].map((visual) => visual.mesh),
      ...[...this.bonds.values()].flatMap((visual) => visual.strands),
    ];
  }

  setHovered(target: PickTarget | null) {
    if (sameTarget(target, this.hovered)) {
      return;
    }
    this.hovered = target;
    this.refreshHighlight();
  }

  /** The atom or bond whose menu is open stays lit while the pointer is away */
  setSelected(target: PickTarget | null) {
    if (sameTarget(target, this.selected)) {
      return;
    }
    this.selected = target;
    this.refreshHighlight();
  }

  /** Tints each remaining piece while the user chooses one to keep */
  setFragmentPreview(preview: FragmentPreview | null) {
    this.preview = preview;
    this.refreshHighlight();
  }

  /** Tints a molecule being attached; only atoms that can bond light up */
  setAttachPreview(preview: AttachPreview | null) {
    this.attach = preview;
    this.refreshHighlight();
  }

  /** Radius of a sphere around the origin enclosing every atom's target position */
  boundingRadius(layout: Layout): number {
    let radius = 0;
    for (const [id, p] of layout) {
      const atom = this.molecule?.atoms.find((a) => a.id === id);
      const ball = atom ? displayRadius(atom.element) : 0;
      radius = Math.max(radius, Math.hypot(p.x, p.y, p.z) + ball);
    }
    return radius;
  }

  /** Current world position of an atom (for tests and UI anchoring) */
  atomPosition(id: AtomId): THREE.Vector3 | null {
    return this.atoms.get(id)?.mesh.position.clone() ?? null;
  }

  dispose() {
    for (const visual of this.atoms.values()) {
      gsap.killTweensOf([visual.position, visual.grow, visual.highlight]);
    }
    for (const visual of this.bonds.values()) {
      gsap.killTweensOf(visual.highlight);
    }
    this.group.clear();
    this.atoms.clear();
    this.bonds.clear();
    this.materials.dispose();
  }

  // -------------------------------------------------------------------------

  private createAtom(id: AtomId, element: ElementSymbol, at: Vec3): AtomVisual {
    const mesh = new THREE.Mesh(sphere, this.materials.atom(element));
    const highlight: HighlightState = { value: 0 };
    mesh.userData.target = { kind: "atom", id } satisfies PickTarget;
    mesh.userData.highlight = highlight;
    this.group.add(mesh);

    const visual: AtomVisual = {
      mesh,
      element,
      position: { x: at.x, y: at.y, z: at.z },
      grow: { value: 0 },
      highlight,
    };
    this.applyAtom(visual);
    return visual;
  }

  private applyAtom({ mesh, element, position, grow }: AtomVisual) {
    mesh.position.set(position.x, position.y, position.z);
    mesh.scale.setScalar(displayRadius(element) * grow.value);
  }

  private retire(visual: AtomVisual, animate: boolean) {
    gsap.killTweensOf([visual.position, visual.grow, visual.highlight]);
    visual.mesh.userData.target = undefined;

    if (!animate) {
      this.group.remove(visual.mesh);
      return;
    }
    gsap.to(visual.grow, {
      value: 0,
      duration: 0.25,
      ease: "power2.in",
      onUpdate: () => this.applyAtom(visual),
      onComplete: () => {
        this.group.remove(visual.mesh);
      },
    });
  }

  private createBond(bond: Bond): BondVisual {
    const group = new THREE.Group();
    // Shared by every strand and its outline, so the whole bond fades together
    const highlight: HighlightState = { value: 0 };
    const strands = Array.from({ length: bond.order }, () => {
      const mesh = new THREE.Mesh(cylinder, this.materials.bond);
      mesh.userData.target = { kind: "bond", id: bond.id } satisfies PickTarget;
      mesh.userData.highlight = highlight;
      this.addOutline(mesh);
      group.add(mesh);
      return mesh;
    });
    this.group.add(group);
    return { bond, group, strands, highlight };
  }

  private removeBond(visual: BondVisual) {
    gsap.killTweensOf(visual.highlight);
    this.group.remove(visual.group);
    this.bonds.delete(visual.bond.id);
  }

  /**
   * Gives a bond strand its outline: a child sharing the geometry, so it
   * follows every move and scale. (Atoms draw their own; see materials.)
   */
  private addOutline(mesh: THREE.Mesh) {
    const outline = new THREE.Mesh(mesh.geometry, this.materials.bondOutline());
    outline.userData.outline = true;
    outline.userData.highlight = mesh.userData.highlight;
    // Never picked: only the mesh itself is in the pickable list
    outline.raycast = () => {};
    mesh.add(outline);
  }

  private paintOutline(mesh: THREE.Mesh, state: OutlineState) {
    const outline = outlineOf(mesh);
    if (outline) {
      outline.material = this.materials.bondOutline(state);
    }
  }

  /** Where a new atom should appear from: a bonded atom already on screen */
  private spawnPoint(
    molecule: Molecule,
    id: AtomId,
    onScreen: ReadonlySet<AtomId>,
  ): Vec3 | undefined {
    for (const neighbour of neighbours(molecule, id)) {
      const visual = onScreen.has(neighbour)
        ? this.atoms.get(neighbour)
        : undefined;
      if (visual) {
        return { ...visual.position };
      }
    }
    return undefined;
  }

  /** A neighbouring atom used to keep double/triple bond strands in-plane */
  private planePoint(bond: Bond): Vec3 | undefined {
    if (!this.molecule) {
      return undefined;
    }
    for (const [end, other] of [
      [bond.a, bond.b],
      [bond.b, bond.a],
    ] as const) {
      const neighbour = neighbours(this.molecule, end).find((n) => n !== other);
      const visual =
        neighbour === undefined ? undefined : this.atoms.get(neighbour);
      if (visual) {
        return visual.position;
      }
    }
    return undefined;
  }

  private exists(target: PickTarget): boolean {
    return target.kind === "atom"
      ? this.atoms.has(target.id)
      : this.bonds.has(target.id);
  }

  private refreshHighlight() {
    const { materials, preview } = this;
    const fragmentOf = new Map<AtomId, number>();
    preview?.fragments.forEach((fragment, index) => {
      for (const id of fragment) {
        fragmentOf.set(id, index);
      }
    });
    const removing = new Set(preview?.removing);
    const fragmentState = (index: number): FragmentState => {
      const active = preview?.active ?? null;
      if (active === null) {
        return "normal";
      }
      return active === index ? "active" : "dimmed";
    };
    const lit = (target: PickTarget) =>
      sameTarget(target, this.hovered) || sameTarget(target, this.selected);

    // While attaching: the incoming piece is tinted, atoms on it that can't
    // bond are dimmed, and only the anchor and bondable atoms light up
    const attach = this.attach;
    const incoming = new Set(attach?.incoming);
    const eligible = new Set(attach?.eligible);
    const canLight = (id: AtomId) =>
      !attach || id === attach.anchor || eligible.has(id);

    for (const [id, visual] of this.atoms) {
      const { element } = visual;
      const fragment = fragmentOf.get(id);

      // Hover and selection fade in; choosing a side swaps materials
      fadeHighlight(
        visual.highlight,
        !preview && canLight(id) && lit({ kind: "atom", id }),
      );

      if (attach && incoming.has(id)) {
        visual.mesh.material = materials.fragmentAtom(
          element,
          0,
          eligible.has(id) ? "normal" : "dimmed",
        );
      } else if (!preview) {
        visual.mesh.material = materials.atom(element);
      } else if (fragment !== undefined) {
        visual.mesh.material = materials.fragmentAtom(
          element,
          fragment,
          fragmentState(fragment),
        );
      } else {
        visual.mesh.material = removing.has(id)
          ? materials.removalAtom(element)
          : materials.atom(element);
      }
    }

    for (const [id, visual] of this.bonds) {
      const { a, b } = visual.bond;
      const fragment = fragmentOf.get(a);
      let material: THREE.Material;
      let outline: OutlineState = "normal";

      fadeHighlight(
        visual.highlight,
        !preview && !attach && lit({ kind: "bond", id }),
      );

      if (attach && incoming.has(a)) {
        material = materials.fragmentBond(0, "normal");
      } else if (!preview) {
        material = materials.bond;
      } else if (fragment !== undefined && fragment === fragmentOf.get(b)) {
        material = materials.fragmentBond(fragment, fragmentState(fragment));
        if (fragmentState(fragment) === "active") {
          outline = { tint: fragmentColor(fragment) };
        }
      } else {
        material = materials.removalBond;
      }

      for (const strand of visual.strands) {
        strand.material = material;
        this.paintOutline(strand, outline);
      }
    }
  }
}

/** Tweens a highlight towards on or off, unless it's already heading there */
function fadeHighlight(state: HighlightState, on: boolean) {
  const target = on ? 1 : 0;
  if (gsap.getTweensOf(state).length === 0 && state.value === target) {
    return;
  }
  gsap.to(state, {
    value: target,
    duration: HIGHLIGHT_FADE,
    ease: "power2.out",
    overwrite: true,
  });
}

function outlineOf(mesh: THREE.Mesh): THREE.Mesh | undefined {
  return mesh.children.find(
    (child): child is THREE.Mesh => child.userData.outline === true,
  );
}
