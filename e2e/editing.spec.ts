import { expect, test } from "@playwright/test";
import { atomPosition, clickAtom, clickBond, open } from "./helpers";

// Atoms and bonds share one id counter: each added atom takes the next id,
// then its bond takes the one after

test("builds propan-2-ol, then removes the middle carbon keeping one side", async ({
  page,
}) => {
  await open(page);
  const atomMenu = page.getByTestId("atom-menu");

  // C1 → C2
  await clickAtom(page, 1);
  await expect(atomMenu.getByTestId("slots")).toHaveText("0 of 4 bonds used");
  await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
  await atomMenu.getByRole("button", { name: "Carbon" }).click();
  await expect(atomMenu).toBeHidden();

  // C2 → C4, C2 → O6
  for (const element of ["Carbon", "Oxygen"]) {
    await clickAtom(page, 2);
    await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
    await atomMenu.getByRole("button", { name: element }).click();
  }

  await expect(page.getByTestId("fillable")).toHaveText("8");
  await page.getByRole("button", { name: /Fill hydrogens/ }).click();
  await expect(page.getByTestId("fillable")).toBeHidden();

  await clickAtom(page, 2);
  await expect(atomMenu.getByTestId("slots")).toHaveText("4 of 4 bonds used");
  await expect(
    atomMenu.getByRole("button", { name: "Add atom or ring" }),
  ).toBeDisabled();

  // Removing C2 leaves three pieces: CH3, CH3 and OH
  await atomMenu.getByRole("button", { name: /Remove atom/ }).click();
  const banner = page.getByTestId("choose-banner");
  await expect(banner).toContainText("3 pieces");

  await clickAtom(page, 6);
  await expect(banner).toBeHidden();
  const remaining = await page.evaluate(() =>
    window.experience!.world.screenPosition(1),
  );
  expect(remaining).toBeNull();

  // Undo brings the whole molecule back
  await page.keyboard.press("ControlOrMeta+z");
  await clickAtom(page, 2);
  await expect(atomMenu.getByTestId("slots")).toHaveText("4 of 4 bonds used");
});

test("changes a bond to a triple bond from the bond menu", async ({ page }) => {
  await open(page);
  const atomMenu = page.getByTestId("atom-menu");
  const bondMenu = page.getByTestId("bond-menu");

  await clickAtom(page, 1);
  await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
  await atomMenu.getByRole("button", { name: "Carbon" }).click();

  await clickBond(page, 1, 2);
  await expect(bondMenu).toContainText("C–C bond");
  await bondMenu.getByRole("button", { name: /Triple/ }).click();
  await expect(bondMenu).toBeHidden();

  await clickAtom(page, 1);
  await expect(atomMenu.getByTestId("slots")).toHaveText("3 of 4 bonds used");
});

test("Escape closes a menu and cancels choosing", async ({ page }) => {
  await open(page, "/?demo=propan2ol");
  const atomMenu = page.getByTestId("atom-menu");

  await clickAtom(page, 1);
  await expect(atomMenu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(atomMenu).toBeHidden();

  // Atom 2 is the middle carbon
  await clickAtom(page, 2);
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("choose-banner")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("choose-banner")).toBeHidden();
});

test("removing the last atom shows the start screen", async ({ page }) => {
  await open(page);

  await clickAtom(page, 1);
  await page
    .getByTestId("atom-menu")
    .getByRole("button", { name: /Remove atom/ })
    .click();

  const empty = page.getByTestId("start-screen");
  await expect(empty).toBeVisible();
  await empty.getByRole("button", { name: "Nitrogen", exact: true }).click();
  await expect(empty).toBeHidden();

  await clickAtom(page, 1);
  await expect(page.getByTestId("atom-menu")).toContainText("Nitrogen");
});

test("bonds two atoms to close a ring", async ({ page }) => {
  // Propane's skeleton: C1–C2–C4
  await open(page);
  const menu = page.getByTestId("atom-menu");
  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Carbon" }).click();
  await clickAtom(page, 2);
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Carbon" }).click();
  await expect(page.getByTestId("molecule-name")).toHaveText("propane");

  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Bond to another atom…" }).click();
  const banner = page.getByTestId("choose-banner");
  await expect(banner).toContainText("Click the atom to bond to");
  // Same gap below the toolbar as above it
  const toolbar = (await page
    .getByRole("navigation", { name: "Tools" })
    .boundingBox())!;
  const bannerBox = (await banner.boundingBox())!;
  expect(bannerBox.y - (toolbar.y + toolbar.height)).toBeCloseTo(toolbar.y, 0);
  await clickAtom(page, 4);

  await expect(banner).toBeHidden();
  await expect(page.getByTestId("molecule-name")).toHaveText("cyclopropane");
  await expect(page.getByTestId("formula")).toHaveText("C3H6");

  // Drawn as a triangle: all three ring bonds the same length on screen
  const a = await atomPosition(page, 1);
  const b = await atomPosition(page, 2);
  const c = await atomPosition(page, 4);
  const side = (p: typeof a, q: typeof a) => Math.hypot(p.x - q.x, p.y - q.y);
  const sides = [side(a, b), side(b, c), side(c, a)];
  expect(Math.max(...sides) / Math.min(...sides)).toBeLessThan(1.15);
});

test("removes a ring bond to open the ring", async ({ page }) => {
  // Cyclopropane: C1–C2–C4 closed back to C1
  await open(page);
  const menu = page.getByTestId("atom-menu");
  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Carbon" }).click();
  await clickAtom(page, 2);
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Carbon" }).click();
  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Bond to another atom…" }).click();
  await clickAtom(page, 4);
  await expect(page.getByTestId("molecule-name")).toHaveText("cyclopropane");

  const bondMenu = page.getByTestId("bond-menu");
  await clickBond(page, 1, 4);
  await bondMenu.getByRole("button", { name: /Remove bond/ }).click();
  await expect(bondMenu).toBeHidden();
  await expect(page.getByTestId("molecule-name")).toHaveText("propane");

  // With the ring open, no bond can be removed
  await clickBond(page, 1, 2);
  await expect(
    bondMenu.getByRole("button", { name: /Remove bond/ }),
  ).toBeDisabled();
});
