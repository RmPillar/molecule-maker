import { expect, test, type Page } from "@playwright/test";
import { clickAtom, open } from "./helpers";

/** Charge badges currently in the scene */
const badges = (page: Page) =>
  page.evaluate(
    () =>
      window.experience!.world.view.group.children.filter(
        (child) => (child as { isSprite?: boolean }).isSprite,
      ).length,
  );

test("charging an atom shows its badge, formula charge and ion name", async ({
  page,
}) => {
  await open(page);
  const menu = page.getByTestId("atom-menu");
  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Oxygen" }).click();

  const name = page.getByTestId("molecule-name");
  const formula = page.getByTestId("formula");
  await expect(name).toHaveText("methanol");

  await clickAtom(page, 2);
  const charge = menu.getByTestId("charge-choice");
  await expect(charge.getByRole("radio")).toHaveText(["−2", "−1", "0", "+1"]);
  // O bonded to carbon has no room to lose a second bond
  await expect(charge.getByRole("radio", { name: "Charge −2" })).toBeDisabled();
  await charge.getByRole("radio", { name: "Charge −1" }).click();

  await expect(name).toHaveText("methanolate");
  await expect(formula).toHaveText("CH3O−");
  await expect(page.getByTestId("formula-charge")).toHaveText("−");
  await expect.poll(() => badges(page)).toBe(1);

  // Back to neutral: the badge goes
  await charge.getByRole("radio", { name: "Charge 0" }).click();
  await expect(name).toHaveText("methanol");
  await expect.poll(() => badges(page)).toBe(0);
  await expect(page.getByTestId("formula-charge")).toHaveCount(0);
});

test("builds a salt by adding a separate ion", async ({ page }) => {
  await open(page);
  const menu = page.getByTestId("atom-menu");
  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Oxygen" }).click();
  await clickAtom(page, 2);
  await menu.getByRole("radio", { name: "Charge −1" }).click();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Library", exact: true }).click();
  const dialog = page.getByTestId("library-dialog");
  await dialog.getByRole("button", { name: "Add sodium ion (Na+)" }).click();
  await expect(dialog).toHaveCount(0);

  await expect(page.getByTestId("molecule-name")).toHaveText(
    "sodium methanolate",
  );
  await expect(page.getByTestId("formula")).toHaveText("CH3NaO");
  await expect.poll(() => badges(page)).toBe(2);

  // The sodium sits next to the oxygen it pairs with (ids: C1, O2, bond 3, Na4)
  const sodium = await page.evaluate(() =>
    window.experience!.world.layout.get(4),
  );
  const oxygen = await page.evaluate(() =>
    window.experience!.world.layout.get(2),
  );
  const gap = Math.hypot(
    sodium!.x - oxygen!.x,
    sodium!.y - oxygen!.y,
    sodium!.z - oxygen!.z,
  );
  expect(gap).toBeCloseTo(2.8, 1);

  // The sodium's menu has no charge to choose and nothing to bond
  await clickAtom(page, 4);
  await expect(menu).toContainText("Sodium ion");
  await expect(menu.getByTestId("slots")).toHaveText("Makes no bonds");
  await expect(menu.getByTestId("charge-choice")).toHaveCount(0);

  // Removing it is one step and leaves the anion
  await menu.getByRole("button", { name: "Remove atom" }).click();
  await expect(page.getByTestId("molecule-name")).toHaveText("methanolate");
});

test("the library has ions and salts, nucleotides and nitro compounds", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Library", exact: true }).click();
  const dialog = page.getByTestId("library-dialog");

  await dialog.getByTestId("library-search").fill("TNT");
  await expect(dialog.locator('[data-library-group="industry"]')).toContainText(
    "TNT",
  );
  await dialog.getByTestId("library-search").fill("ATP");
  await expect(dialog.locator('[data-library-group="dna"]')).toContainText(
    "ATP",
  );

  await dialog.getByTestId("library-search").fill("sodium chloride");
  const ions = dialog.locator('[data-library-group="ions"]');
  await expect(ions).toContainText("Ions and salts");
  await ions.getByRole("button", { name: /^Sodium chloride/ }).click();

  await expect(page.getByTestId("molecule-name")).toHaveText("sodium chloride");
  await expect(page.getByTestId("formula")).toHaveText("NaCl");
  await expect.poll(() => badges(page)).toBe(2);
});
