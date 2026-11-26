import * as THREE from "three/webgpu";
import gsap from "gsap";
import { aromaticRings } from "../core/aromatic";
import { chargeLabel, type ElementSymbol } from "../core/elements";
import type { Layout } from "../core/layout/layout";
import {
  add,
  length,
  normalize,
  rejection,
  sub,
  ZERO,
  type Vec3,
} from "../core/layout/vec";
import {
  chargeOf,
  neighbours,
  type AtomId,
  type Bond,
  type BondId,
  type BondOrder,
  type Molecule,
} from "../core/molecule";
import type { MeasureMode } from "../stores/display";
import {
  sameTarget,
  type AttachPreview,
  type FragmentPreview,
  type PickTarget,
} from "../core/selection";
import {
  bondCylinders,
  SINGLE_RADIUS,
  STICK_BONDS,
  stickCylinders,
} from "./bondGeometry";
import {
  displayRadius,
  fragmentColor,
  LABEL_WORLD_HEIGHT,
  Materials,
  PLAIN,
  REMOVAL,
  type FragmentState,
  type HighlightState,
  type OutlineState,
  type Paint,
} from "./materials";
import { formatLength } from "./measure";
import {
  bondHiddenInStick,
  hiddenInStick,
  stickLabel,
  stickLabelKey,
  type StickLabel,
} from "./stickLabels";

/**
 * Balls and sticks, or a stick drawing like a skeletal formula: thin lines,
 * carbons as bare corners, other atoms as labels with their hydrogens
 */
export type MoleculeStyle = "balls" | "stick";

const MOVE_DURATION = 0.45;
const POP_DURATION = 0.35;

interface AtomVisual {
  readonly mesh: THREE.Mesh;
  readonly element: ElementSymbol;
  /** Changes in place when only the charge is edited */
  charge: number;
  /** "+", "2−" pinned to the atom's upper edge when it's charged */
  badge: THREE.Sprite | null;
  /** What the badge says; empty for none */
  badgeText: string;
  /** In the stick style: the atom's letters, unless it's a bare corner */
  label: {
    readonly sprite: THREE.Sprite;
    readonly key: string;
    readonly text: StickLabel;
  } | null;
  /** A hydrogen folded into its atom's label in the stick style */
  hidden: boolean;
  /** Stick style: a dot of line rounding off a bare corner's joint */
  joint: THREE.Mesh | null;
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
  /** To a hydrogen folded into a label, in the stick style */
  readonly hidden: boolean;
  /** Its length label, while one is shown */
  measure: { readonly sprite: THREE.Sprite; readonly text: string } | null;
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

/** Stick style: the background disc behind a label, in ångströms */
const STICK_BACKING_RADIUS = 0.32;
/** Stick style: a bare corner's (mostly invisible) dot, sized for clicking */
const STICK_DOT_RADIUS = 0.25;
/** How far in front of the balls (or a drawing's labels) a length label sits */
const MEASURE_CLEARANCE = 0.08;
/** Length labels are drawn last, over the atoms */
const MEASURE_RENDER_ORDER = 10;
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
  private style: MoleculeStyle = "balls";
  private hovered: PickTarget | null = null;
  private selected: PickTarget | null = null;
  private preview: FragmentPreview | null = null;
  private attach: AttachPreview | null = null;
  private measureMode: MeasureMode = "off";
  private lengths: ReadonlyMap<BondId, number> = new Map();

  // Scratch objects reused every frame
  private start = new THREE.Vector3();
  private end = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private normal = new THREE.Vector3();
  private cameraUp = new THREE.Vector3();
  private towardCamera = new THREE.Vector3();

  /**
   * Updates meshes to match `molecule` placed at `layout`, drawn in `style`.
   * `duration` overrides how long existing atoms take to glide (e.g. a mode
   * switch).
   */
  sync(
    molecule: Molecule,
    layout: Layout,
    {
      animate = true,
      duration: moveDuration = MOVE_DURATION,
      style = this.style,
    }: { animate?: boolean; duration?: number; style?: MoleculeStyle } = {},
  ) {
    this.molecule = molecule;
    const duration = animate ? moveDuration : 0;
    const stick = style === "stick";
    if (style !== this.style) {
      this.style = style;
      // Every bond is drawn differently
      for (const visual of [...this.bonds.values()]) {
        this.removeBond(visual);
      }
    }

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
        existing.charge = chargeOf(atom);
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

    // Charges, labels and folded-in hydrogens follow the latest edit
    for (const [id, visual] of this.atoms) {
      this.updateMarks(id, visual, molecule, layout);
    }

    // Aromatic rings show a circle instead of alternating double bonds,
    // except in a stick drawing, which shows them as drawn
    const rings = stick ? [] : aromaticRings(molecule);
    const aromatic = new Set(rings.flatMap((ring) => ring.bonds));
    const drawnOrder = (bond: Bond): BondOrder =>
      aromatic.has(bond.id) ? 1 : bond.order;
    const hidden = (bond: Bond) => stick && bondHiddenInStick(molecule, bond);

    // Bonds are rebuilt only when they appear or change how they're drawn
    const bondIds = new Set(molecule.bonds.map((bond) => bond.id));
    for (const [id, visual] of this.bonds) {
      const current = molecule.bonds.find((bond) => bond.id === id);
      if (
        !bondIds.has(id) ||
        current?.order !== visual.bond.order ||
        drawnOrder(current) !== visual.drawnOrder ||
        hidden(current) !== visual.hidden
      ) {
        this.removeBond(visual);
      }
    }
    for (const bond of molecule.bonds) {
      if (!this.bonds.has(bond.id)) {
        this.bonds.set(
          bond.id,
          this.createBond(bond, drawnOrder(bond), hidden(bond)),
        );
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

    const stick = this.style === "stick";
    for (const { bond, drawnOrder, strands, hidden } of this.bonds.values()) {
      const a = this.atoms.get(bond.a);
      const b = this.atoms.get(bond.b);
      if (!a || !b || hidden) {
        continue;
      }
      const cylinders = stick
        ? stickCylinders(
            a.position,
            b.position,
            drawnOrder,
            // A stick drawing's double bonds lie in its plane
            this.planePoint(bond) ?? inPlanePoint(a.position, b.position),
            drawnOrder === 2 ? this.insideOf(bond) : undefined,
          )
        : bondCylinders(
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
    this.placeMeasures();
  }

  /**
   * Sits each length label on its bond's middle, in front of both ends'
   * balls so they don't cut into it
   */
  private placeMeasures() {
    for (const { bond, measure } of this.bonds.values()) {
      const a = this.atoms.get(bond.a);
      const b = this.atoms.get(bond.b);
      if (!measure || !a || !b) {
        continue;
      }
      const clearance =
        this.style === "stick"
          ? STICK_BACKING_RADIUS
          : Math.max(displayRadius(a.element), displayRadius(b.element));
      measure.sprite.position
        .set(
          (a.position.x + b.position.x) / 2,
          (a.position.y + b.position.y) / 2,
          (a.position.z + b.position.z) / 2,
        )
        .addScaledVector(this.towardCamera, clearance + MEASURE_CLEARANCE);
      measure.sprite.scale.setScalar(Math.min(a.grow.value, b.grow.value));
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
      ...[...this.atoms.values()]
        .filter((visual) => !visual.hidden)
        .map((visual) => visual.mesh),
      ...[...this.bonds.values()]
        .filter((visual) => !visual.hidden)
        .flatMap((visual) => visual.strands),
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

  /** Which bonds show their length: none, the one pointed at, or all */
  setMeasureMode(mode: MeasureMode) {
    this.measureMode = mode;
    this.refreshMeasures();
  }

  /** The lengths to label bonds with, in ångströms */
  setBondLengths(lengths: ReadonlyMap<BondId, number>) {
    this.lengths = lengths;
    this.refreshMeasures();
  }

  /** The label text on each bond currently showing its length (for tests) */
  shownMeasures(): Map<BondId, string> {
    return new Map(
      [...this.bonds.values()]
        .filter((visual) => visual.measure)
        .map((visual) => [visual.bond.id, visual.measure!.text]),
    );
  }

  /** Radius of a sphere around the origin enclosing every atom's target position */
  boundingRadius(layout: Layout): number {
    let radius = 0;
    for (const [id, p] of layout) {
      const atom = this.molecule?.atoms.find((a) => a.id === id);
      const ball = !atom
        ? 0
        : this.style === "stick"
          ? STICK_BACKING_RADIUS
          : displayRadius(atom.element);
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
      position: { x: at.x, y: at.y, z: at.z },
      grow: { value: 0 },
      highlight,
      badge: null,
      badgeText: "",
      label: null,
      hidden: false,
      joint: null,
    };
    this.applyAtom(visual);
    return visual;
  }

  /**
   * Brings the atom's extras up to date: its charge badge (balls), or its
   * label and whether it's folded into another's (stick)
   */
  private updateMarks(
    id: AtomId,
    visual: AtomVisual,
    molecule: Molecule,
    layout: Layout,
  ) {
    const stick = this.style === "stick";
    visual.hidden = stick && hiddenInStick(molecule, id);
    visual.mesh.visible = !visual.hidden;

    // The stick style writes the charge into the label instead
    const badgeText = stick ? "" : chargeLabel(visual.charge);
    if (badgeText !== visual.badgeText) {
      visual.badgeText = badgeText;
      if (visual.badge) {
        this.group.remove(visual.badge);
        visual.badge = null;
      }
      if (badgeText) {
        visual.badge = new THREE.Sprite(this.materials.badge(badgeText));
        // Never picked; clicks go to the atom underneath
        visual.badge.raycast = () => {};
        this.group.add(visual.badge);
      }
    }

    const text = stick ? stickLabel(molecule, id, layout) : null;
    const key = text && stickLabelKey(text);
    if (key !== (visual.label?.key ?? null)) {
      if (visual.label) {
        this.group.remove(visual.label.sprite);
        visual.label = null;
      }
      if (text && key) {
        const { material, anchor } = this.materials.stickLabel(key, text);
        const sprite = new THREE.Sprite(material);
        // The element's letter sits on the atom, its hydrogens to one side
        sprite.center.set(anchor, 0.5);
        sprite.userData.highlight = visual.highlight;
        // Never picked; clicks go to the atom underneath
        sprite.raycast = () => {};
        this.group.add(sprite);
        visual.label = { sprite, key, text };
      }
    }
    const wantsJoint = stick && !visual.hidden && !visual.label;
    if (wantsJoint && !visual.joint) {
      visual.joint = new THREE.Mesh(sphere, this.materials.stickLine());
      visual.joint.userData.highlight = visual.highlight;
      visual.joint.raycast = () => {};
      this.group.add(visual.joint);
    } else if (!wantsJoint && visual.joint) {
      this.group.remove(visual.joint);
      visual.joint = null;
    }
    this.applyAtom(visual);
  }

  private applyAtom(visual: AtomVisual) {
    const { mesh, element, position, grow, badge, label, joint } = visual;
    const radius =
      (this.style === "balls"
        ? displayRadius(element)
        : label
          ? STICK_BACKING_RADIUS
          : STICK_DOT_RADIUS) * grow.value;
    mesh.position.set(position.x, position.y, position.z);
    mesh.scale.setScalar(radius);
    if (joint) {
      joint.position.copy(mesh.position);
      joint.scale.setScalar(STICK_BONDS.single * grow.value);
    }
    if (label) {
      // In front of its backing disc, facing the camera
      label.sprite.position
        .copy(mesh.position)
        .addScaledVector(this.towardCamera, radius * 1.05);
      const { aspect } = this.materials.stickLabel(label.key, label.text);
      label.sprite.scale.set(
        LABEL_WORLD_HEIGHT * aspect * grow.value,
        LABEL_WORLD_HEIGHT * grow.value,
        1,
      );
    }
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
      if (visual.label) {
        this.group.remove(visual.label.sprite);
      }
      if (visual.joint) {
        this.group.remove(visual.joint);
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

  private createBond(
    bond: Bond,
    drawnOrder: BondOrder,
    hidden: boolean,
  ): BondVisual {
    const group = new THREE.Group();
    group.visible = !hidden;
    // Shared by every strand and its outline, so the whole bond fades together
    const highlight: HighlightState = { value: 0 };
    const strands = Array.from({ length: drawnOrder }, () => {
      const mesh = new THREE.Mesh(cylinder, this.materials.bond);
      mesh.userData.target = { kind: "bond", id: bond.id } satisfies PickTarget;
      mesh.userData.highlight = highlight;
      // Drawn lines have no outline
      if (this.style === "balls") {
        this.addOutline(mesh);
      }
      group.add(mesh);
      return mesh;
    });
    this.group.add(group);
    return {
      bond,
      drawnOrder,
      group,
      strands,
      highlight,
      hidden,
      measure: null,
    };
  }

  private removeBond(visual: BondVisual) {
    gsap.killTweensOf(visual.highlight);
    this.group.remove(visual.group);
    if (visual.measure) {
      this.group.remove(visual.measure.sprite);
    }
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
      // Folded-in hydrogens sit on their atom, so show no direction
      const visual = neighbours(this.molecule, end)
        .filter((n) => n !== other)
        .map((n) => this.atoms.get(n))
        .find((v) => v && !v.hidden);
      if (visual) {
        return visual.position;
      }
    }
    return undefined;
  }

  /**
   * Which side of a double bond its second line goes in a stick drawing:
   * towards the other bonds at both ends (into a ring, say). None if either
   * end has no other bond, as for C=O, whose lines then straddle it.
   */
  private insideOf(bond: Bond): Vec3 | undefined {
    const a = this.atoms.get(bond.a)?.position;
    const b = this.atoms.get(bond.b)?.position;
    if (!this.molecule || !a || !b) {
      return undefined;
    }
    const axis = normalize(sub(b, a));
    let sum = ZERO;
    for (const [end, other, from] of [
      [bond.a, bond.b, a],
      [bond.b, bond.a, b],
    ] as const) {
      const others = neighbours(this.molecule, end)
        .filter((n) => n !== other)
        .map((n) => this.atoms.get(n))
        .filter((v) => v !== undefined && !v.hidden);
      if (others.length === 0) {
        return undefined;
      }
      for (const visual of others) {
        const side = rejection(sub(visual!.position, from), axis);
        if (length(side) > 1e-6) {
          sum = add(sum, normalize(side));
        }
      }
    }
    return length(sum) > 1e-3 ? sum : undefined;
  }

  private exists(target: PickTarget): boolean {
    return target.kind === "atom"
      ? this.atoms.has(target.id)
      : this.bonds.has(target.id);
  }

  private paintAtom(visual: AtomVisual, paint: Paint) {
    const { materials } = this;
    const { element, label } = visual;
    if (this.style === "stick") {
      visual.mesh.material = materials.stickDot(label !== null, paint);
      if (visual.joint) {
        visual.joint.material = materials.stickLine(paint);
      }
      if (label) {
        label.sprite.material = materials.stickLabel(
          label.key,
          label.text,
          paint,
        ).material;
      }
      return;
    }
    visual.mesh.material =
      paint.kind === "fragment"
        ? materials.fragmentAtom(element, paint.index, paint.state)
        : paint.kind === "removal"
          ? materials.removalAtom(element)
          : materials.atom(element, visual.charge);
  }

  private paintBond(visual: BondVisual, paint: Paint) {
    const { materials } = this;
    let material: THREE.Material;
    let outline: OutlineState = "normal";
    if (this.style === "stick") {
      material = materials.stickLine(paint);
    } else if (paint.kind === "fragment") {
      material = materials.fragmentBond(paint.index, paint.state);
      if (paint.state === "active") {
        outline = { tint: fragmentColor(paint.index) };
      }
    } else {
      material =
        paint.kind === "removal" ? materials.removalBond : materials.bond;
    }
    for (const strand of visual.strands) {
      strand.material = material;
      this.paintOutline(strand, outline);
    }
  }

  /**
   * Adds, updates or removes length labels: on every drawn bond, or only
   * the one hovered or selected
   */
  private refreshMeasures() {
    for (const [id, visual] of this.bonds) {
      const length = this.lengths.get(id);
      const target: PickTarget = { kind: "bond", id };
      const wanted =
        length !== undefined &&
        !visual.hidden &&
        (this.measureMode === "all" ||
          (this.measureMode === "hover" &&
            (sameTarget(target, this.hovered) ||
              sameTarget(target, this.selected))));
      const text = wanted ? formatLength(length) : null;
      if (text === (visual.measure?.text ?? null)) {
        continue;
      }
      if (visual.measure) {
        this.group.remove(visual.measure.sprite);
        visual.measure = null;
      }
      if (text) {
        const sprite = new THREE.Sprite(this.materials.measure(text));
        // After the molecule, which it's drawn over
        sprite.renderOrder = MEASURE_RENDER_ORDER;
        // Never picked; clicks go to the bond underneath
        sprite.raycast = () => {};
        this.group.add(sprite);
        visual.measure = { sprite, text };
      }
    }
    this.placeMeasures();
  }

  private refreshHighlight() {
    const { preview } = this;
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

    const fragmentPaint = (index: number): Paint => ({
      kind: "fragment",
      index,
      state: fragmentState(index),
    });

    for (const [id, visual] of this.atoms) {
      const fragment = fragmentOf.get(id);

      // Hover and selection fade in; choosing a side swaps materials
      fadeHighlight(
        visual.highlight,
        !preview && canLight(id) && lit({ kind: "atom", id }),
      );

      let paint: Paint = PLAIN;
      if (attach && incoming.has(id)) {
        paint = {
          kind: "fragment",
          index: 0,
          state: eligible.has(id) ? "normal" : "dimmed",
        };
      } else if (preview && fragment !== undefined) {
        paint = fragmentPaint(fragment);
      } else if (preview && removing.has(id)) {
        paint = REMOVAL;
      }
      this.paintAtom(visual, paint);
    }

    for (const [id, visual] of this.bonds) {
      const { a, b } = visual.bond;
      const fragment = fragmentOf.get(a);

      fadeHighlight(
        visual.highlight,
        !preview && !attach && lit({ kind: "bond", id }),
      );

      let paint: Paint = PLAIN;
      if (attach && incoming.has(a)) {
        paint = { kind: "fragment", index: 0, state: "normal" };
      } else if (preview) {
        paint =
          fragment !== undefined && fragment === fragmentOf.get(b)
            ? fragmentPaint(fragment)
            : REMOVAL;
      }
      this.paintBond(visual, paint);
    }

    this.refreshMeasures();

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

/** A point beside `a` in the XY plane, square to the bond from `a` to `b` */
function inPlanePoint(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - (b.y - a.y), y: a.y + (b.x - a.x), z: a.z };
}

function outlineOf(mesh: THREE.Mesh): THREE.Mesh | undefined {
  return mesh.children.find(
    (child): child is THREE.Mesh => child.userData.outline === true,
  );
}
