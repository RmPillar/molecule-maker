import * as THREE from "three/webgpu";
import gsap from "gsap";
import { aromaticRings } from "../core/aromatic";
import { chargeLabel, type ElementSymbol } from "../core/elements";
import type { Layout } from "../core/layout/layout";
import type { Vec3 } from "../core/layout/vec";
import {
  chargeOf,
  neighbours,
  type AtomId,
  type Bond,
  type BondId,
  type BondOrder,
  type Molecule,
} from "../core/molecule";
import {
  sameTarget,
  type AttachPreview,
  type FragmentPreview,
  type PickTarget,
} from "../core/selection";
import { bondCylinders, SINGLE_RADIUS } from "./bondGeometry";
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
  /** Changes in place when only the charge is edited */
  charge: number;
  /** "+", "2−" pinned to the atom's upper edge when it's charged */
  badge: THREE.Sprite | null;
  /** Animated centre; tweened by GSAP, read every frame */
  readonly position: { x: number; y: number; z: number };
  /** 0 → 1 while popping in, 1 → 0 while being removed */
  readonly grow: { value: number };
  /** Hover/selection amount read by the shader; tweened by GSAP */
  readonly highlight: HighlightState;
}

interface BondVisual {
  readonly bond: Bond;
  /** Strands drawn: one for a bond in an aromatic ring, whatever its order */
  readonly drawnOrder: BondOrder;
  readonly group: THREE.Group;
  readonly strands: THREE.Mesh[];
  readonly highlight: HighlightState;
}

/** The circle drawn inside an aromatic ring for its delocalised electrons */
interface RingVisual {
  readonly atoms: readonly AtomId[];
  readonly bonds: readonly BondId[];
  readonly mesh: THREE.Mesh;
  /** 0 → 1 while appearing, 1 → 0 while going */
  readonly grow: { value: number };
}

const HIGHLIGHT_FADE = 0.18;
/** Ring circle radius as a fraction of the ring's own radius */
const RING_CIRCLE_SCALE = 0.58;
/** Ring circle tube radius in ångströms */
const RING_CIRCLE_TUBE = SINGLE_RADIUS * 0.8;

const UP = new THREE.Vector3(0, 1, 0);
/** How far up the ball its badge sits, as a fraction of its radius */
const BADGE_RISE = 0.8;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const sphere = new THREE.SphereGeometry(1, 40, 24);
// Unit cylinder along +Y, centred on the origin
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 20, 1);
// Unit-radius circle in the XY plane; scaled to each ring every frame
const ringCircle = new THREE.TorusGeometry(1, RING_CIRCLE_TUBE / 0.85, 12, 48);

/**
 * Keeps sphere and cylinder meshes in step with a molecule and its layout.
 * Bonds are recomputed every frame from the (possibly animating) atoms.
 */
export default class MoleculeView {
  readonly group = new THREE.Group();
  private materials = new Materials();
  private atoms = new Map<AtomId, AtomVisual>();
  private bonds = new Map<BondId, BondVisual>();
  private rings = new Map<string, RingVisual>();
  private molecule: Molecule | null = null;
  private hovered: PickTarget | null = null;
  private selected: PickTarget | null = null;
  private preview: FragmentPreview | null = null;
  private attach: AttachPreview | null = null;

  // Scratch objects reused every frame
  private start = new THREE.Vector3();
  private end = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private normal = new THREE.Vector3();
  private cameraUp = new THREE.Vector3();
  private towardCamera = new THREE.Vector3();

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
        if (existing.charge !== chargeOf(atom)) {
          existing.charge = chargeOf(atom);
          this.updateBadge(existing);
        }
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
      const visual = this.createAtom(
        atom.id,
        atom.element,
        chargeOf(atom),
        origin ?? target,
      );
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

    // Aromatic rings show a circle instead of alternating double bonds
    const rings = aromaticRings(molecule);
    const aromatic = new Set(rings.flatMap((ring) => ring.bonds));
    const drawnOrder = (bond: Bond): BondOrder =>
      aromatic.has(bond.id) ? 1 : bond.order;

    // Bonds are rebuilt only when they appear or change how they're drawn
    const bondIds = new Set(molecule.bonds.map((bond) => bond.id));
    for (const [id, visual] of this.bonds) {
      const current = molecule.bonds.find((bond) => bond.id === id);
      if (
        !bondIds.has(id) ||
        current?.order !== visual.bond.order ||
        drawnOrder(current) !== visual.drawnOrder
      ) {
        this.removeBond(visual);
      }
    }
    for (const bond of molecule.bonds) {
      if (!this.bonds.has(bond.id)) {
        this.bonds.set(bond.id, this.createBond(bond, drawnOrder(bond)));
      }
    }
    this.syncRings(rings, animate);

    if (this.hovered && !this.exists(this.hovered)) {
      this.hovered = null;
    }
    this.refreshHighlight();
  }

  /**
   * Per-frame: apply animated atom positions and re-fit bonds to them.
   * Charge badges are placed facing `camera`.
   */
  update(camera?: THREE.Camera) {
    this.updateRings();
    if (camera) {
      this.cameraUp.copy(UP).applyQuaternion(camera.quaternion);
      camera.getWorldDirection(this.towardCamera).negate();
    }
    for (const visual of this.atoms.values()) {
      this.applyAtom(visual);
    }

    for (const { bond, drawnOrder, strands } of this.bonds.values()) {
      const a = this.atoms.get(bond.a);
      const b = this.atoms.get(bond.b);
      if (!a || !b) {
        continue;
      }
      const cylinders = bondCylinders(
        a.position,
        b.position,
        drawnOrder,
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

  /** Fits each ring circle to its (possibly moving) atoms */
  private updateRings() {
    for (const ring of this.rings.values()) {
      const points = ring.atoms.map((id) => this.atoms.get(id));
      if (points.some((p) => !p)) {
        continue;
      }
      const positions = points.map((p) => p!.position);
      const centre = new THREE.Vector3();
      for (const p of positions) {
        centre.add(this.start.set(p.x, p.y, p.z));
      }
      centre.divideScalar(positions.length);

      // Newell's method: a stable normal even if the ring isn't quite flat
      this.normal.set(0, 0, 0);
      positions.forEach((p, i) => {
        const q = positions[(i + 1) % positions.length]!;
        this.normal.x += (p.y - q.y) * (p.z + q.z);
        this.normal.y += (p.z - q.z) * (p.x + q.x);
        this.normal.z += (p.x - q.x) * (p.y + q.y);
      });
      if (this.normal.lengthSq() < 1e-12) {
        continue;
      }
      this.normal.normalize();

      let radius = 0;
      for (const p of positions) {
        radius += this.start.set(p.x, p.y, p.z).distanceTo(centre);
      }
      radius = (radius / positions.length) * RING_CIRCLE_SCALE;
      const grow = Math.min(
        ring.grow.value,
        ...points.map((p) => p!.grow.value),
      );

      ring.mesh.position.copy(centre);
      ring.mesh.quaternion.setFromUnitVectors(Z_AXIS, this.normal);
      ring.mesh.scale.setScalar(radius * grow);
    }
  }

  /** Adds circles for new aromatic rings and removes ones that went */
  private syncRings(rings: ReturnType<typeof aromaticRings>, animate: boolean) {
    const keys = new Map(
      rings.map((ring) => [
        [...ring.atoms].sort((a, b) => a - b).join(","),
        ring,
      ]),
    );
    for (const [key, visual] of this.rings) {
      if (!keys.has(key)) {
        this.rings.delete(key);
        gsap.killTweensOf(visual.grow);
        if (animate) {
          gsap.to(visual.grow, {
            value: 0,
            duration: 0.2,
            ease: "power2.in",
            onUpdate: () => this.updateRings(),
            onComplete: () => this.group.remove(visual.mesh),
          });
        } else {
          this.group.remove(visual.mesh);
        }
      }
    }
    for (const [key, ring] of keys) {
      if (this.rings.has(key)) {
        continue;
      }
      const mesh = new THREE.Mesh(ringCircle, this.materials.bond);
      mesh.userData.highlight = { value: 0 } satisfies HighlightState;
      this.addOutline(mesh);
      this.group.add(mesh);
      const visual: RingVisual = {
        atoms: ring.atoms,
        bonds: ring.bonds,
        mesh,
        grow: { value: animate ? 0 : 1 },
      };
      this.rings.set(key, visual);
      if (animate) {
        gsap.to(visual.grow, {
          value: 1,
          duration: POP_DURATION,
          ease: "back.out(2)",
        });
      }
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
    for (const visual of this.rings.values()) {
      gsap.killTweensOf(visual.grow);
    }
    this.group.clear();
    this.atoms.clear();
    this.bonds.clear();
    this.rings.clear();
    this.materials.dispose();
  }

  // -------------------------------------------------------------------------

  private createAtom(
    id: AtomId,
    element: ElementSymbol,
    charge: number,
    at: Vec3,
  ): AtomVisual {
    const mesh = new THREE.Mesh(sphere, this.materials.atom(element, charge));
    const highlight: HighlightState = { value: 0 };
    mesh.userData.target = { kind: "atom", id } satisfies PickTarget;
    mesh.userData.highlight = highlight;
    this.group.add(mesh);

    const visual: AtomVisual = {
      mesh,
      element,
      charge,
      badge: null,
      position: { x: at.x, y: at.y, z: at.z },
      grow: { value: 0 },
      highlight,
    };
    this.updateBadge(visual);
    this.applyAtom(visual);
    return visual;
  }

  /** Adds, swaps or removes the atom's charge badge */
  private updateBadge(visual: AtomVisual) {
    const label = chargeLabel(visual.charge);
    if (visual.badge) {
      this.group.remove(visual.badge);
      visual.badge = null;
    }
    if (label) {
      visual.badge = new THREE.Sprite(this.materials.badge(label));
      // Never picked; clicks go to the atom underneath
      visual.badge.raycast = () => {};
      this.group.add(visual.badge);
      this.applyAtom(visual);
    }
  }

  private applyAtom({ mesh, element, position, grow, badge }: AtomVisual) {
    const radius = displayRadius(element) * grow.value;
    mesh.position.set(position.x, position.y, position.z);
    mesh.scale.setScalar(radius);
    if (badge) {
      // On the ball's upper edge as seen, and at its front so the ball
      // itself doesn't hide it (other atoms in front still do)
      badge.position
        .copy(mesh.position)
        .addScaledVector(this.cameraUp, radius * BADGE_RISE)
        .addScaledVector(this.towardCamera, radius * 1.05);
      badge.scale.setScalar(grow.value);
    }
  }

  private retire(visual: AtomVisual, animate: boolean) {
    gsap.killTweensOf([visual.position, visual.grow, visual.highlight]);
    visual.mesh.userData.target = undefined;

    const remove = () => {
      this.group.remove(visual.mesh);
      if (visual.badge) {
        this.group.remove(visual.badge);
      }
    };
    if (!animate) {
      remove();
      return;
    }
    gsap.to(visual.grow, {
      value: 0,
      duration: 0.25,
      ease: "power2.in",
      onUpdate: () => this.applyAtom(visual),
      onComplete: remove,
    });
  }

  private createBond(bond: Bond, drawnOrder: BondOrder): BondVisual {
    const group = new THREE.Group();
    // Shared by every strand and its outline, so the whole bond fades together
    const highlight: HighlightState = { value: 0 };
    const strands = Array.from({ length: drawnOrder }, () => {
      const mesh = new THREE.Mesh(cylinder, this.materials.bond);
      mesh.userData.target = { kind: "bond", id: bond.id } satisfies PickTarget;
      mesh.userData.highlight = highlight;
      this.addOutline(mesh);
      group.add(mesh);
      return mesh;
    });
    this.group.add(group);
    return { bond, drawnOrder, group, strands, highlight };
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
        visual.mesh.material = materials.atom(element, visual.charge);
      } else if (fragment !== undefined) {
        visual.mesh.material = materials.fragmentAtom(
          element,
          fragment,
          fragmentState(fragment),
        );
      } else {
        visual.mesh.material = removing.has(id)
          ? materials.removalAtom(element)
          : materials.atom(element, visual.charge);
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

    // A ring's circle takes on its bonds' look (tinted when choosing a side)
    for (const ring of this.rings.values()) {
      const strand = this.bonds.get(ring.bonds[0]!)?.strands[0];
      const outline = strand && outlineOf(strand);
      const circleOutline = outlineOf(ring.mesh);
      if (strand && outline && circleOutline) {
        ring.mesh.material = strand.material;
        circleOutline.material = outline.material;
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
