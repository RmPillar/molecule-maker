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

test("the start screen fits below the toolbar with even gaps, scrolling inside", async ({
  page,
}) => {
  for (const height of [520, 1200]) {
    await page.setViewportSize({ width: 1000, height });
    await open(page, "/", {}, { startWith: null });
    const panel = page.getByTestId("start-screen");
    await expect(panel).toBeVisible();
    await page.waitForTimeout(300);

    const toolbar = (await page
      .getByRole("navigation", { name: "Tools" })
      .boundingBox())!;
    const box = (await panel.boundingBox())!;
    const above = box.y - (toolbar.y + toolbar.height);
    const below = height - (box.y + box.height);
    expect(above, `gap above at ${height}px`).toBeGreaterThanOrEqual(15.5);
    expect(Math.abs(above - below), `gaps at ${height}px`).toBeLessThan(1.5);

    if (height === 520) {
      // Too tall to fit, so it scrolls within itself
      const scroll = await panel.evaluate((el) => ({
        client: el.clientHeight,
        content: el.scrollHeight,
      }));
      expect(scroll.content).toBeGreaterThan(scroll.client);
      await panel.hover();
      await page.mouse.wheel(0, 600);
      await expect
        .poll(() => panel.evaluate((el) => el.scrollTop))
        .toBeGreaterThan(0);
    }
  }
});
