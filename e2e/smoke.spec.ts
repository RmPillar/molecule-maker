import { expect, test } from "@playwright/test";
import { fakePubChem } from "./helpers";

test("loads the app and renders without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  await fakePubChem(page);
  await page.goto("/");

  await expect(page).toHaveTitle("Molecule Maker");
  await expect(
    page.getByRole("heading", { name: "Molecule Maker" }),
  ).toBeVisible();

  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box?.width).toBeGreaterThan(0);
  expect(box?.height).toBeGreaterThan(0);

  // Give the renderer a few frames to initialise and surface any errors
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});
