import * as THREE from "three/webgpu";
import gsap from "gsap";
import {
  cameraFar,
  cameraNear,
  cameraProjectionMatrix,
  cameraProjectionMatrixInverse,
  asin,
  atan,
  clamp,
  color,
  cross,
  dFdx,
  dFdy,
  dot,
  length,
  min,
  float,
  max,
  modelScale,
  select,
  sqrt,
  uniform,
  varying,
  vec3,
  viewZToPerspectiveDepth,
  mix,
  modelViewMatrix,
  normalLocal,
  normalize,
  positionLocal,
  screenDPR,
  screenSize,
  sin,
  texture,
  time,
  vec2,
  vec4,
} from "three/tsl";
import {
  ALL_ELEMENTS,
  chargeLabel,
  ELEMENTS,
  type ElementSymbol,
} from "../core/elements";
import {
  CHARGE_COLORS,
  elementColor,
  SCENE_COLORS,
  type ResolvedTheme,
} from "../theme";
import type { StickLabel } from "./stickLabels";

/** Ball radius for an element: hydrogen clearly small, halogens clearly large */
export function displayRadius(element: ElementSymbol): number {
  return 0.12 + 0.35 * ELEMENTS[element].covalentRadius;
}

const colorUniform = (hex: number) => uniform(new THREE.Color(hex));
type ColorUniform = ReturnType<typeof colorUniform>;

// Theme colours live in uniforms shared by every material, so a theme change
// can tween them without recompiling anything
const palette = {
  background: colorUniform(SCENE_COLORS.light.background),
  bond: colorUniform(SCENE_COLORS.light.bond),
  line: colorUniform(SCENE_COLORS.light.line),
  positive: colorUniform(CHARGE_COLORS.light.positive),
  negative: colorUniform(CHARGE_COLORS.light.negative),
  positiveOutline: colorUniform(CHARGE_COLORS.light.positiveOutline),
  negativeOutline: colorUniform(CHARGE_COLORS.light.negativeOutline),
  elements: Object.fromEntries(
    ALL_ELEMENTS.map((symbol) => [
      symbol,
      colorUniform(elementColor(symbol, "light")),
    ]),
  ) as Record<ElementSymbol, ColorUniform>,
};

/** The canvas background as it currently is (mid-fade during a change) */
export const sceneBackground = (): THREE.Color => palette.background.value;

/** Moves the scene's colours to a theme's, over `duration` seconds */
export function applyTheme(theme: ResolvedTheme, duration: number) {
  const targets: [THREE.Color, number][] = [
    [palette.background.value, SCENE_COLORS[theme].background],
    [palette.bond.value, SCENE_COLORS[theme].bond],
    [palette.line.value, SCENE_COLORS[theme].line],
    [palette.positive.value, CHARGE_COLORS[theme].positive],
    [palette.negative.value, CHARGE_COLORS[theme].negative],
    [palette.positiveOutline.value, CHARGE_COLORS[theme].positiveOutline],
    [palette.negativeOutline.value, CHARGE_COLORS[theme].negativeOutline],
    ...ALL_ELEMENTS.map(
      (symbol) =>
        [palette.elements[symbol].value, elementColor(symbol, theme)] as [
          THREE.Color,
          number,
        ],
    ),
  ];
  for (const [current, hex] of targets) {
    const target = new THREE.Color(hex);
    gsap.killTweensOf(current);
    if (duration === 0) {
      current.copy(target);
    } else {
      gsap.to(current, {
        r: target.r,
        g: target.g,
        b: target.b,
        duration,
        ease: "power2.inOut",
      });
    }
  }
}
const HIGHLIGHT_COLOR = 0x60a5fa;
const REMOVAL_COLOR = 0xef4444;
const OUTLINE_COLOR = 0x18181b;
const HIGHLIGHT_OUTLINE_COLOR = 0x2563eb;

/** Outline thickness in CSS pixels */
const ATOM_OUTLINE_PX = 2.5;
// Thinner on bonds so double/triple bond strands stay distinct
const BOND_OUTLINE_PX = 1.25;
/**
 * Scale taking the atom sphere mesh (40 × 24 segments) from touching the true
 * sphere at its vertices to fully enclosing it, faces included
 */
const SPHERE_FACET_COVER = 1.01;

/** One tint per piece when choosing which side to keep (avoids red and blue) */
export const FRAGMENT_COLORS = [0x22c55e, 0xf59e0b, 0xa855f7, 0x06b6d4];

/** How a piece looks while the user chooses which one to keep */
export type FragmentState = "normal" | "active" | "dimmed";

export type OutlineState = "normal" | { tint: number };

/**
 * How an atom or bond is coloured: as usual, tinted as one of the pieces
 * while choosing a side (or attaching), or red for removal
 */
export type Paint =
  | { kind: "plain" }
  | { kind: "fragment"; index: number; state: FragmentState }
  | { kind: "removal" };

export const PLAIN: Paint = { kind: "plain" };
export const REMOVAL: Paint = { kind: "removal" };

function paintOptions(paint: Paint): SurfaceOptions {
  if (paint.kind === "fragment") {
    return { tint: fragmentColor(paint.index), state: paint.state };
  }
  return paint.kind === "removal" ? { tint: REMOVAL_COLOR } : {};
}

const paintKey = (paint: Paint) =>
  paint.kind === "fragment" ? `${paint.index}:${paint.state}` : paint.kind;

/** Pulses the glow on the piece under the pointer while choosing a side */
const pulse = (base: number) => sin(time.mul(6)).mul(0.1).add(base);

/** Strength of the blue glow on a hovered or selected atom or bond */
const HOVER_GLOW = 0.3;

/** How highlighted (hovered or selected) a mesh is, 0–1; tweened per object */
export interface HighlightState {
  value: number;
}

// One uniform shared by every material, set from the object being drawn
const highlightAmount = uniform(0).onObjectUpdate(
  ({ object }) =>
    (object?.userData.highlight as HighlightState | undefined)?.value ?? 0,
);

// Two tones: a lit side and a shadow side, with a hard edge between them
const toonGradient = (() => {
  const texture = new THREE.DataTexture(
    new Uint8Array([150, 255]),
    2,
    1,
    THREE.RedFormat,
  );
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
})();

interface SurfaceOptions {
  /** Wash the colour towards this tint (choosing a piece, removal) */
  tint?: number;
  state?: FragmentState;
  /** Fades in a blue glow by the object's highlight amount */
  highlightable?: boolean;
}

const BLACK = 0x000000;

/** Base colour and glow for a surface in a given state */
function shading(
  baseColor: ColorUniform,
  { tint, state = "normal", highlightable = false }: SurfaceOptions,
) {
  const washed = mix(
    baseColor,
    color(tint ?? BLACK),
    tint === undefined ? 0 : 0.55,
  );
  // Built the same way in every state (scaled by 0 or 1) so the node graph
  // keeps one shape
  const activeGlow = color(tint ?? HIGHLIGHT_COLOR)
    .mul(pulse(0.3))
    .mul(float(state === "active" ? 1 : 0));
  // A steady glow; only how much of it shows is animated (fading in and out)
  const hoverGlow = color(HIGHLIGHT_COLOR)
    .mul(HOVER_GLOW)
    .mul(highlightAmount.mul(float(highlightable ? 1 : 0)));
  return {
    // Unchosen pieces fade towards the background
    base: state === "dimmed" ? mix(washed, palette.background, 0.65) : washed,
    glow: activeGlow.add(hoverGlow),
  };
}

/** An outline colour that fades to blue by the object's highlight amount */
const outlineColour = (hex: number | ColorUniform, highlightable: boolean) =>
  mix(
    typeof hex === "number" ? color(hex) : hex,
    color(HIGHLIGHT_OUTLINE_COLOR),
    highlightAmount.mul(float(highlightable ? 1 : 0)),
  );

/**
 * An unlit colour for the stick style: tinted like `shading`, and turning
 * blue by the object's highlight amount when plain
 */
function flatColour(baseColor: ColorUniform, options: SurfaceOptions) {
  const { base, glow } = shading(baseColor, {
    ...options,
    highlightable: false,
  });
  return mix(
    base.add(glow),
    color(HIGHLIGHT_COLOR),
    highlightAmount.mul(float(options.highlightable ? 1 : 0)),
  );
}

const toonMaterial = () =>
  new THREE.MeshToonNodeMaterial({ gradientMap: toonGradient });

/** Cel-shaded surface in an element's colour, optionally tinted or lit */
function surface(baseColor: ColorUniform, options: SurfaceOptions = {}) {
  const { base, glow } = shading(baseColor, options);
  const material = toonMaterial();
  material.colorNode = base;
  material.emissiveNode = glow;
  return material;
}

/**
 * Atoms draw their own outline. The sphere is enlarged on screen by more than
 * the outline width; each fragment casts its view ray at the true sphere.
 * Hits are shaded with the exact sphere normal; misses within the outline
 * width of the sphere's silhouette form the ring, the rest are dropped.
 *
 * The ring's width is measured per fragment rather than taken from the mesh:
 * the faceted mesh sits inside the true sphere between vertices, and up close
 * perspective shows more of the sphere than its widest vertices, both of
 * which would thin the ring as the camera zooms in.
 *
 * For depth the whole atom, ring included, is a flat disc at the sphere's
 * front-most point. A bond tilted even slightly towards the camera really
 * does poke out through the curved front of the ball near its edge, which
 * looks messy with outlines; the disc hides anything behind it, so bonds
 * tuck cleanly under the atom unless they point well towards the viewer.
 */
function atomSurface(
  baseColor: ColorUniform,
  {
    tint,
    state = "normal",
    highlightable = false,
    outline = OUTLINE_COLOR,
  }: SurfaceOptions & { outline?: number | ColorUniform },
) {
  const { base, glow } = shading(baseColor, { tint, state, highlightable });
  const material = toonMaterial();
  // The ring's outer edge is soft; with MSAA this antialiases it
  material.alphaToCoverage = true;

  const centre = modelViewMatrix.mul(vec4(0, 0, 0, 1)).xyz;
  const radius = modelScale.x;
  const distance = length(centre);

  // Vertex: grow the mesh to cover the sphere's true silhouette (facets and
  // perspective), then push outwards in screen space past the outline width.
  // Recover the pushed point's view-space position so the fragment knows its
  // exact ray
  const sinSilhouette = min(radius.div(distance), 0.99);
  const cover = float(SPHERE_FACET_COVER).div(
    sqrt(float(1).sub(sinSilhouette.mul(sinSilhouette))),
  );
  const clip = cameraProjectionMatrix
    .mul(modelViewMatrix)
    .mul(vec4(positionLocal.mul(cover), 1));
  const expanded = vec4(
    clip.xy.add(screenOffset(ATOM_OUTLINE_PX + 2).mul(clip.w)),
    clip.z,
    clip.w,
  );
  material.vertexNode = expanded;
  const unprojected = cameraProjectionMatrixInverse.mul(expanded);
  const rayPoint = varying(unprojected.xyz.div(unprojected.w));

  // Fragment: ray from the camera (view-space origin) against the sphere
  const direction = normalize(rayPoint);
  const along = dot(direction, centre);
  const discriminant = along
    .mul(along)
    .sub(dot(centre, centre))
    .add(radius.mul(radius));
  const hits = discriminant.greaterThanEqual(0);
  const hit = direction.mul(along.sub(sqrt(max(discriminant, 0))));

  // How far the ray passes outside the silhouette, as an angle, then in
  // pixels using how fast that angle changes across the screen
  const outside = atan(length(cross(direction, centre)), along).sub(
    asin(sinSilhouette),
  );
  const perPixel = length(vec2(dFdx(outside), dFdy(outside)));
  const pixelsOutside = outside.div(max(perPixel, 1e-7));
  material.opacityNode = select(
    hits,
    float(1),
    clamp(
      float(ATOM_OUTLINE_PX).mul(screenDPR).sub(pixelsOutside).add(0.5),
      0,
      1,
    ),
  );

  material.normalNode = select(
    hits,
    hit.sub(centre).div(radius),
    vec3(0, 0, 1),
  );
  // The ring is unlit: black base plus the outline colour as emission
  material.colorNode = select(hits, base, color(BLACK)).toColor();
  material.emissiveNode = select(
    hits,
    glow,
    outlineColour(outline, highlightable),
  ).toColor();
  material.depthNode = viewZToPerspectiveDepth(
    centre.z.add(radius),
    cameraNear,
    cameraFar,
  );
  return material;
}

/** Clip-space xy offset (before × w) moving a vertex `pixels` along its normal */
function screenOffset(pixels: number) {
  const toClip = cameraProjectionMatrix.mul(modelViewMatrix);
  const direction = normalize(toClip.mul(vec4(normalLocal, 0)).xy);
  return direction
    .mul(vec2(pixels * 2, pixels * 2))
    .mul(screenDPR)
    .div(screenSize);
}

/**
 * Inverted hull: the mesh's back faces pushed outwards along their normals
 * in screen space, so the outline is the same thickness at any zoom.
 */
function outlineMaterial(hex: number, pixels: number, highlightable: boolean) {
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  const toClip = cameraProjectionMatrix.mul(modelViewMatrix);
  const clip = toClip.mul(vec4(positionLocal, 1));
  // Pixels → clip space, undoing the perspective divide
  material.vertexNode = vec4(
    clip.xy.add(screenOffset(pixels).mul(clip.w)),
    clip.z,
    clip.w,
  );
  material.colorNode = outlineColour(hex, highlightable);
  return material;
}

/**
 * Shared materials. Hover and selection fade via each object's highlight
 * amount; choosing a side swaps between cached variants.
 */
export class Materials {
  private cache = new Map<string, THREE.Material>();
  private textures = new Map<string, THREE.CanvasTexture>();
  private labels = new Map<
    string,
    { map: THREE.CanvasTexture; aspect: number; anchor: number }
  >();

  /** An atom; a charged one has its outline tinted blue (+) or red (−) */
  atom(element: ElementSymbol, charge = 0) {
    const sign = Math.sign(charge);
    return this.get(`atom:${element}:${sign}`, () =>
      atomSurface(palette.elements[element], {
        highlightable: true,
        outline:
          sign > 0
            ? palette.positiveOutline
            : sign < 0
              ? palette.negativeOutline
              : OUTLINE_COLOR,
      }),
    );
  }

  /**
   * A charge badge ("+", "2−"): a flat pill in the charge's colour with a
   * white label and the usual dark outline, a constant `BADGE_PX` tall on
   * screen. Its sprite's scale grows it in and out.
   */
  badge(label: string): THREE.SpriteNodeMaterial {
    return this.get(`badge:${label}`, () => {
      const { canvas, aspect } = badgeCanvas(label);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.NoColorSpace;
      this.textures.set(label, map);

      const material = new THREE.SpriteNodeMaterial({ transparent: true });
      material.sizeAttenuation = false;
      // Screen pixels → view-space size, undoing the projection
      material.scaleNode = vec2(BADGE_PX * aspect, BADGE_PX)
        .mul(2)
        .mul(screenDPR)
        .div(screenSize.y.mul(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y));
      const sample = texture(map);
      const fill = label.includes("+") ? palette.positive : palette.negative;
      // Red channel: the pill inside its outline; green: the label
      material.colorNode = mix(
        mix(color(OUTLINE_COLOR), fill, sample.r),
        color(0xffffff),
        sample.g,
      );
      material.opacityNode = sample.a;
      return material;
    }) as THREE.SpriteNodeMaterial;
  }

  /**
   * A bond length label ("1.54 Å"): a pill of background with the text in
   * the line colour, a constant `MEASURE_PX` tall on screen
   */
  measure(text: string): THREE.SpriteNodeMaterial {
    return this.get(`measure:${text}`, () => {
      const { canvas, aspect } = badgeCanvas(text, {
        font: "600 38px system-ui, sans-serif",
        border: 4,
      });
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.NoColorSpace;
      this.textures.set(`measure:${text}`, map);

      // Drawn over everything, so atoms in front never hide a length
      const material = new THREE.SpriteNodeMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      material.sizeAttenuation = false;
      material.scaleNode = vec2(MEASURE_PX * aspect, MEASURE_PX)
        .mul(2)
        .mul(screenDPR)
        .div(screenSize.y.mul(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y));
      const sample = texture(map);
      // A faint rim of line colour, so the pill reads over bonds and balls
      material.colorNode = mix(
        mix(
          mix(palette.background, palette.line, 0.35),
          palette.background,
          sample.r,
        ),
        palette.line,
        sample.g,
      );
      material.opacityNode = sample.a;
      return material;
    }) as THREE.SpriteNodeMaterial;
  }

  get bond() {
    return this.get("bond", () =>
      surface(palette.bond, { highlightable: true }),
    );
  }

  get removalBond() {
    return this.get("removal-bond", () =>
      surface(palette.bond, { tint: REMOVAL_COLOR }),
    );
  }

  fragmentAtom(element: ElementSymbol, fragment: number, state: FragmentState) {
    return this.get(`atom:${element}:${fragment}:${state}`, () =>
      atomSurface(palette.elements[element], {
        tint: fragmentColor(fragment),
        state,
        outline: state === "active" ? fragmentColor(fragment) : OUTLINE_COLOR,
      }),
    );
  }

  fragmentBond(fragment: number, state: FragmentState) {
    return this.get(`bond:${fragment}:${state}`, () =>
      surface(palette.bond, { tint: fragmentColor(fragment), state }),
    );
  }

  removalAtom(element: ElementSymbol) {
    return this.get(`removal:${element}`, () =>
      atomSurface(palette.elements[element], { tint: REMOVAL_COLOR }),
    );
  }

  /** Inverted-hull outline for bond strands (atoms draw their own) */
  bondOutline(state: OutlineState = "normal") {
    const hex = state === "normal" ? OUTLINE_COLOR : state.tint;
    return this.get(`outline:${hex}`, () =>
      outlineMaterial(hex, BOND_OUTLINE_PX, state === "normal"),
    );
  }

  /** A stick-style bond line */
  stickLine(paint: Paint = PLAIN) {
    return this.get(`stick-line:${paintKey(paint)}`, () => {
      const material = new THREE.MeshBasicNodeMaterial();
      material.colorNode = flatColour(palette.line, {
        ...paintOptions(paint),
        highlightable: paint.kind === "plain",
      });
      return material;
    });
  }

  /**
   * What a stick-style atom's (pickable) mesh shows. Behind a label it's a
   * disc of background, hiding the ends of the bond lines as a drawing
   * leaves a gap around its letters. A bare corner is a dot that appears
   * only when highlighted, or tinted while choosing a side.
   */
  stickDot(labelled: boolean, paint: Paint = PLAIN) {
    if (labelled) {
      return this.get("stick-backing", () => {
        const material = new THREE.MeshBasicNodeMaterial();
        material.colorNode = palette.background;
        return material;
      });
    }
    return this.get(`stick-dot:${paintKey(paint)}`, () => {
      const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
      });
      const { tint, state } = paintOptions(paint);
      material.colorNode = color(tint ?? HIGHLIGHT_COLOR);
      material.opacityNode =
        tint === undefined
          ? highlightAmount.mul(STICK_DOT_OPACITY)
          : float(state === "dimmed" ? 0.15 : STICK_DOT_OPACITY);
      return material;
    });
  }

  /**
   * An atom's label in the stick style ("O", "NH₂", "HO", "N⁺"), in the
   * element's colour (carbon and hydrogen in the line colour). `key`
   * identifies the text; see `stickLabelKey`.
   */
  stickLabel(
    key: string,
    text: StickLabel,
    paint: Paint = PLAIN,
  ): { material: THREE.SpriteNodeMaterial; aspect: number; anchor: number } {
    let drawn = this.labels.get(key);
    if (!drawn) {
      const { canvas, aspect, anchor } = labelCanvas(text);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.NoColorSpace;
      this.textures.set(`label:${key}`, map);
      drawn = { map, aspect, anchor };
      this.labels.set(key, drawn);
    }
    const { map, aspect, anchor } = drawn;
    const material = this.get(`stick-label:${key}:${paintKey(paint)}`, () => {
      const material = new THREE.SpriteNodeMaterial({
        transparent: true,
        // The transparent box around the letters mustn't hide lines
        depthWrite: false,
      });
      const base =
        text.element === "C" || text.element === "H"
          ? palette.line
          : palette.elements[text.element];
      material.colorNode = flatColour(base, {
        ...paintOptions(paint),
        highlightable: paint.kind === "plain",
      });
      material.opacityNode = texture(map).a;
      return material;
    }) as THREE.SpriteNodeMaterial;
    return { material, aspect, anchor };
  }

  dispose() {
    for (const material of this.cache.values()) {
      material.dispose();
    }
    for (const map of this.textures.values()) {
      map.dispose();
    }
    this.cache.clear();
    this.textures.clear();
    this.labels.clear();
  }

  private get(key: string, create: () => THREE.Material): THREE.Material {
    let material = this.cache.get(key);
    if (!material) {
      this.cache.set(key, (material = create()));
    }
    return material;
  }
}

/** Charge badge height in CSS pixels */
export const BADGE_PX = 19;
/** Bond length label height in CSS pixels */
export const MEASURE_PX = 22;

/**
 * Draws a badge's shape as a mask: alpha is the whole pill, red the part
 * inside its outline, green the label. Colours are applied in the shader so
 * they can follow the theme.
 */
function badgeCanvas(
  label: string,
  {
    font = `800 ${label.length > 1 ? 44 : 60}px system-ui, sans-serif`,
    border = 6,
  }: { font?: string; border?: number } = {},
) {
  const height = 64;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = font;
  const width = Math.max(
    height,
    Math.ceil(measure.measureText(label).width + height * 0.55),
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const pill = (inset: number) => {
    ctx.beginPath();
    ctx.roundRect(
      inset,
      inset,
      width - inset * 2,
      height - inset * 2,
      (height - inset * 2) / 2,
    );
    ctx.fill();
  };
  ctx.fillStyle = "rgb(0, 0, 0)";
  pill(0);
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = "rgb(255, 0, 0)";
  pill(border);
  ctx.fillStyle = "rgb(0, 255, 0)";
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Optically centred: minus signs and digits sit a touch high otherwise
  ctx.fillText(label, width / 2, height / 2 + 3);
  return { canvas, aspect: width / height };
}

/** How opaque a stick-style corner dot is when shown */
const STICK_DOT_OPACITY = 0.45;

const SUBSCRIPT_DIGITS = "₀₁₂₃₄₅₆₇₈₉";

/** The label as plain text, e.g. "NH₃⁺" (for tests and accessibility) */
export function labelString(text: StickLabel): string {
  const h =
    text.hydrogens === 0
      ? ""
      : `H${text.hydrogens > 1 ? [...String(text.hydrogens)].map((d) => SUBSCRIPT_DIGITS[Number(d)]).join("") : ""}`;
  const charge = chargeLabel(text.charge);
  return text.hydrogensFirst
    ? `${h}${text.element}${charge}`
    : `${text.element}${h}${charge}`;
}

/** Canvas size of a label's main letters, in pixels */
const LABEL_FONT_PX = 64;
const LABEL_HEIGHT_PX = 112;

/**
 * Draws a label as a mask (alpha only; the colour is applied in the shader
 * so it can follow the theme): the element, its hydrogens with a subscript
 * count, and the charge as a superscript. Returns the width over height,
 * and where the element's centre is across it (0–1), so the sprite can be
 * anchored on the atom.
 */
function labelCanvas(text: StickLabel) {
  const family = "system-ui, sans-serif";
  const main = `600 ${LABEL_FONT_PX}px ${family}`;
  const small = `600 ${Math.round(LABEL_FONT_PX * 0.66)}px ${family}`;
  // Each run: text, font, and baseline shift (down is positive)
  const runs: { text: string; font: string; shift: number }[] = [];
  const hydrogens = () => {
    if (text.hydrogens > 0) {
      runs.push({ text: "H", font: main, shift: 0 });
    }
    if (text.hydrogens > 1) {
      runs.push({
        text: String(text.hydrogens),
        font: small,
        shift: LABEL_FONT_PX * 0.28,
      });
    }
  };
  if (text.hydrogensFirst) {
    hydrogens();
  }
  const elementRun = runs.length;
  runs.push({ text: text.element, font: main, shift: 0 });
  if (!text.hydrogensFirst) {
    hydrogens();
  }
  const charge = chargeLabel(text.charge);
  if (charge) {
    runs.push({ text: charge, font: small, shift: -LABEL_FONT_PX * 0.42 });
  }

  const measure = document.createElement("canvas").getContext("2d")!;
  const widths = runs.map((run) => {
    measure.font = run.font;
    return measure.measureText(run.text).width;
  });
  const padding = 6;
  const width = Math.ceil(widths.reduce((a, b) => a + b, 0) + padding * 2);
  const elementStart =
    padding + widths.slice(0, elementRun).reduce((a, b) => a + b, 0);
  const elementCentre = elementStart + widths[elementRun]! / 2;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = LABEL_HEIGHT_PX;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  let x = padding;
  runs.forEach((run, i) => {
    ctx.font = run.font;
    // Optically centred on the atom: capitals sit a touch high otherwise
    ctx.fillText(run.text, x, LABEL_HEIGHT_PX / 2 + 3 + run.shift);
    x += widths[i]!;
  });
  return {
    canvas,
    aspect: width / LABEL_HEIGHT_PX,
    anchor: elementCentre / width,
  };
}

/** World height of a label sprite per pixel of its canvas, in ångströms */
export const LABEL_WORLD_HEIGHT = (0.55 / LABEL_FONT_PX) * LABEL_HEIGHT_PX;

export const fragmentColor = (index: number) =>
  FRAGMENT_COLORS[index % FRAGMENT_COLORS.length]!;
