/** Screen space (CSS pixels) covered by UI along each edge of the canvas */
export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Camera view offset that moves the centre of the picture to the centre of
 * the uncovered area (for `PerspectiveCamera.setViewOffset`).
 */
export function viewOffset(insets: Insets): { x: number; y: number } {
  return {
    x: -(insets.left - insets.right) / 2,
    y: -(insets.top - insets.bottom) / 2,
  };
}

/**
 * Camera distance at which a sphere of `radius` fits the uncovered area,
 * with `margin` to spare.
 */
export function fitDistance(
  radius: number,
  {
    fov,
    width,
    height,
    insets = NO_INSETS,
    margin = 1.2,
  }: {
    fov: number;
    width: number;
    height: number;
    insets?: Insets;
    margin?: number;
  },
): number {
  const tanHalf = Math.tan((fov * Math.PI) / 360);
  const freeHeight = Math.max(
    height - insets.top - insets.bottom,
    height * 0.25,
  );
  const freeWidth = Math.max(width - insets.left - insets.right, width * 0.25);
  const halfVertical = Math.atan((tanHalf * freeHeight) / height);
  const halfHorizontal = Math.atan((tanHalf * freeWidth) / height);
  return (radius * margin) / Math.sin(Math.min(halfVertical, halfHorizontal));
}

/**
 * The toolbar (top centre) always covers the top. Treats the info panel
 * (bottom-left) as covering the left edge when the screen is wide enough to
 * sit the molecule beside it, otherwise the bottom. The choice depends on
 * the panel's width only, not its height, so the framing doesn't flip when
 * PubChem details make the panel taller.
 */
export function insetsFor(
  viewport: { width: number; height: number },
  toolbar: { bottom: number } | null,
  panel: { top: number; right: number } | null,
  gap = 12,
): Insets {
  const top = toolbar ? toolbar.bottom + gap : 0;
  if (!panel) {
    return { top, right: 0, bottom: 0, left: 0 };
  }
  const beside = viewport.width - panel.right >= viewport.width / 2;
  return beside
    ? { top, right: 0, bottom: 0, left: panel.right + gap }
    : { top, right: 0, bottom: viewport.height - panel.top + gap, left: 0 };
}
