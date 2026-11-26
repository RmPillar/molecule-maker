import { expect, test } from "@playwright/test";
import { open } from "./helpers";

test("tooltips line up with the toolbar's edge, centred on their button", async ({
  page,
}) => {
  await open(page);
  const menu = (await page
    .getByRole("navigation", { name: "Tools" })
    .boundingBox())!;

  for (const name of ["Fit to view", "Undo", "Fill hydrogens"]) {
    const button = page.getByRole("button", { name, exact: true });
    await button.hover();
    const tooltip = button.locator("..").getByTestId("tooltip");
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveCSS("opacity", "1");

    const tip = (await tooltip.boundingBox())!;
    const box = (await button.boundingBox())!;
    expect(tip.y - (menu.y + menu.height)).toBeCloseTo(8, 0);
    expect(tip.x + tip.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
  }
});

test("nudges a tooltip that would run off the screen", async ({ page }) => {
  // Narrow enough for the toolbar to reach the screen's edges
  await page.setViewportSize({ width: 460, height: 800 });
  await open(page);
  const button = page.getByRole("button", { name: "Open", exact: true });
  await button.hover();
  const tooltip = button.locator("..").getByTestId("tooltip");
  await expect(tooltip).toHaveCSS("opacity", "1");

  const tip = (await tooltip.boundingBox())!;
  expect(tip.x).toBeCloseTo(8, 0);
  // Still sits above its own button
  const box = (await button.boundingBox())!;
  expect(tip.x).toBeLessThan(box.x + box.width / 2);
  expect(tip.x + tip.width).toBeGreaterThan(box.x + box.width / 2);
});

test("picks the display mode from a menu below its button", async ({
  page,
}) => {
  await open(page);
  const toggle = page.getByRole("button", { name: "Display mode" });
  const options = page.getByRole("menu", { name: "Display mode" });

  await toggle.click();
  await expect(options).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();

  await toggle.click();
  await options.getByRole("menuitemradio", { name: "Realistic" }).click();
  await expect(options).toBeHidden();
  await toggle.click();
  await expect(
    options.getByRole("menuitemradio", { name: "Realistic" }),
  ).toHaveAttribute("aria-checked", "true");

  // Clicking elsewhere closes it
  await page.mouse.click(200, 200);
  await expect(options).toBeHidden();
});
