import { expect, test, type Page } from "@playwright/test";
import { clickAtom, open } from "./helpers";

// Distance between two atoms in the layout currently on screen
const bondLength = (page: Page, a: number, b: number) =>
  page.evaluate(
    ([a, b]) => {
      const layout = window.experience!.world.layout;
      const p = layout.get(a)!;
      const q = layout.get(b)!;
      return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    },
    [a, b] as [number, number],
  );

// Angle at `centre` in degrees
const bondAngle = (page: Page, a: number, centre: number, b: number) =>
  page.evaluate(
    ([a, centre, b]) => {
      const layout = window.experience!.world.layout;
      const [p, c, q] = [layout.get(a)!, layout.get(centre)!, layout.get(b)!];
      const u = [p.x - c.x, p.y - c.y, p.z - c.z];
      const v = [q.x - c.x, q.y - c.y, q.z - c.z];
      const dot = u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!;
      return (
        (Math.acos(dot / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI
      );
    },
    [a, centre, b] as [number, number, number],
  );

async function setMode(page: Page, mode: "Simple" | "Realistic") {
  await page.getByRole("button", { name: "Display mode" }).click();
  await page.getByRole("menuitemradio", { name: mode }).click();
  await expect(page.getByTestId("shape-status")).toBeHidden({
    timeout: 20_000,
  });
}

test("switches between textbook and realistic shapes", async ({ page }) => {
  // Hexane: C1–C2–C4–C6–C8–C10 (bonds take the odd ids)
  await open(page, "/?demo=hexane");
  expect(await bondAngle(page, 1, 2, 4)).toBeCloseTo(180);

  await setMode(page, "Realistic");
  await page.getByRole("button", { name: "Display mode" }).click();
  await expect(
    page.getByRole("menuitemradio", { name: "Realistic" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  const angle = await bondAngle(page, 1, 2, 4);
  expect(angle).toBeGreaterThan(105);
  expect(angle).toBeLessThan(118);
  expect(await bondLength(page, 1, 2)).toBeCloseTo(1.53, 1);

  await setMode(page, "Simple");
  expect(await bondAngle(page, 1, 2, 4)).toBeCloseTo(180);
});

test("edits made in realistic mode stay realistic", async ({ page }) => {
  await open(page);
  await setMode(page, "Realistic");
  const atomMenu = page.getByTestId("atom-menu");

  // C1 → C2, then C2 → C4
  await clickAtom(page, 1);
  await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
  await atomMenu.getByRole("button", { name: "Carbon" }).click();
  await clickAtom(page, 2);
  await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
  await atomMenu.getByRole("button", { name: "Carbon" }).click();
  await expect(page.getByTestId("shape-status")).toBeHidden({
    timeout: 20_000,
  });

  await expect.poll(() => bondAngle(page, 1, 2, 4)).toBeLessThan(118);
});
