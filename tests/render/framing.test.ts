import { describe, expect, it } from "vitest";
import {
  fitDistance,
  insetsFor,
  NO_INSETS,
  viewOffset,
} from "../../src/render/framing";

describe("viewOffset", () => {
  it("is zero without insets", () => {
    expect(viewOffset(NO_INSETS)).toEqual({ x: -0, y: -0 });
  });

  it("shifts the picture towards the uncovered side", () => {
    // Panel on the left, bar on top: the centre moves right and down
    expect(viewOffset({ top: 48, right: 0, bottom: 0, left: 400 })).toEqual({
      x: -200,
      y: -24,
    });
  });
});

describe("fitDistance", () => {
  const view = { fov: 45, width: 1200, height: 800 };

  it("fits a sphere in the full view", () => {
    const distance = fitDistance(5, { ...view, margin: 1 });
    // Vertical is the tighter axis: r / sin(22.5°)
    expect(distance).toBeCloseTo(5 / Math.sin((22.5 * Math.PI) / 180));
  });

  it("moves further back when part of the view is covered", () => {
    const full = fitDistance(5, view);
    const covered = fitDistance(5, {
      ...view,
      insets: { top: 0, right: 0, bottom: 0, left: 800 },
    });

    expect(covered).toBeGreaterThan(full);
  });

  it("never treats the view as smaller than a quarter of the screen", () => {
    const extreme = fitDistance(5, {
      ...view,
      insets: { top: 0, right: 0, bottom: 0, left: 5000 },
    });

    expect(Number.isFinite(extreme)).toBe(true);
  });
});

describe("insetsFor", () => {
  const viewport = { width: 1200, height: 800 };

  it("covers just the top bar without a panel", () => {
    expect(insetsFor(viewport, { bottom: 48 }, null)).toEqual({
      top: 48,
      right: 0,
      bottom: 0,
      left: 0,
    });
  });

  it("treats a short panel as covering the bottom", () => {
    // 412 × 800 hidden on the left vs 252 × 1200 along the bottom
    expect(
      insetsFor(viewport, { bottom: 48 }, { top: 560, right: 400 }),
    ).toEqual({
      top: 48,
      right: 0,
      bottom: 252,
      left: 0,
    });
  });

  it("treats a tall panel as covering the left", () => {
    expect(
      insetsFor(viewport, { bottom: 48 }, { top: 100, right: 400 }),
    ).toEqual({
      top: 48,
      right: 0,
      bottom: 0,
      left: 412,
    });
  });

  it("treats the panel as a bottom sheet on narrow screens", () => {
    expect(
      insetsFor(
        { width: 400, height: 800 },
        { bottom: 48 },
        { top: 560, right: 384 },
      ),
    ).toEqual({
      top: 48,
      right: 0,
      bottom: 252,
      left: 0,
    });
  });
});
