import { expect, test } from "@playwright/test";
import { atomPosition, open } from "./helpers";

test("frames the molecule clear of the toolbar and info panel", async ({
  page,
}) => {
  // Hexane: carbons 1, 2, 4, 6, 8, 10 (bonds take the odd ids)
  await open(page, "/?demo=hexane");
  const panel = (await page.getByTestId("info-panel").boundingBox())!;
  const menu = (await page
    .getByRole("navigation", { name: "Tools" })
    .boundingBox())!;

  for (const id of [1, 2, 4, 6, 8, 10]) {
    const { x, y } = await atomPosition(page, id);
    const behindPanel = x < panel.x + panel.width && y > panel.y;
    expect(behindPanel, `atom ${id} at ${x},${y}`).toBe(false);
    expect(y).toBeGreaterThan(menu.y + menu.height);
  }
});

test("Fit to view brings a panned-away molecule back", async ({ page }) => {
  await open(page, "/?demo=hexane");
  await atomPosition(page, 1);

  // Pan the camera far off to one side
  await page.evaluate(() => {
    const { controls } = window.experience!.camera;
    controls.target.set(40, 0, 0);
    controls.object.position.x += 40;
  });
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.experience!.world.screenPosition(1)!))
          .x,
    )
    .toBeLessThan(0);

  await page.keyboard.press("f");
  const viewport = page.viewportSize()!;
  for (const id of [1, 10]) {
    const { x, y } = await atomPosition(page, id);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(viewport.width);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(viewport.height);
  }

  // The button does the same
  await page.evaluate(() =>
    window.experience!.camera.controls.target.set(-40, 0, 0),
  );
  await page.getByRole("button", { name: "Fit to view" }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window.experience!.camera.controls.target.length()),
    )
    .toBeLessThan(0.01);
});
