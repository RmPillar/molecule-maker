import { describe, expect, it, vi } from "vitest";
import { NoConformerError, resolveLayout } from "../../src/chem/layouts";
import type { Layout } from "../../src/core/layout/layout";
import { layoutSimple } from "../../src/core/layout/simple";
import { distance, vec3 } from "../../src/core/layout/vec";
import { DEMOS } from "../../src/dev/demos";

const molecule = DEMOS.propan2ol!();

describe("resolveLayout", () => {
  it("uses the simple layout without asking for a conformer", async () => {
    const chem = { conformer: vi.fn() };

    const layout = await resolveLayout(molecule, "simple", new Map(), chem);

    expect(layout).toEqual(layoutSimple(molecule));
    expect(chem.conformer).not.toHaveBeenCalled();
  });

  it("rotates the conformer to match what's on screen", async () => {
    const shown = layoutSimple(molecule);
    // A conformer that is the shown layout turned 90° about Z and moved
    const turned: Layout = new Map(
      [...shown].map(([id, p]) => [id, vec3(-p.y + 4, p.x - 2, p.z + 1)]),
    );
    const chem = { conformer: vi.fn().mockResolvedValue(turned) };

    const layout = await resolveLayout(molecule, "realistic", shown, chem);

    for (const [id, p] of layout) {
      expect(distance(p, shown.get(id)!)).toBeLessThan(1e-6);
    }
  });

  it("throws when no conformer can be found", async () => {
    const chem = { conformer: vi.fn().mockResolvedValue(null) };

    await expect(
      resolveLayout(molecule, "realistic", new Map(), chem),
    ).rejects.toThrow(NoConformerError);
  });
});
