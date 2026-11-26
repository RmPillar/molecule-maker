import { expect, test } from "@playwright/test";
import { atomPosition, clickAtom, open, openSection } from "./helpers";

test("replaces an atom, removing hydrogens that no longer fit", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Fill hydrogens" }).click();
  await expect(page.getByTestId("formula")).toHaveText("CH4");

  await clickAtom(page, 1);
  const menu = page.getByTestId("atom-menu");
  await menu.getByRole("button", { name: "Replace atom" }).click();
  await expect(menu).toContainText("Replace Carbon");
  // Hydrogens that don't fit oxygen are removed; carbon is what it already is
  await expect(menu.getByRole("button", { name: "Carbon" })).toBeDisabled();
  await menu.getByRole("button", { name: "Oxygen" }).click();

  await expect(page.getByTestId("formula")).toHaveText("H2O");
  await expect(page.getByTestId("slots")).toHaveCount(0);
});

test("saves to My molecules, then attaches one where the user clicks", async ({
  page,
}) => {
  // Methanol's skeleton: C1–O2
  await open(page);
  const menu = page.getByTestId("atom-menu");
  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Oxygen" }).click();
  await expect(page.getByTestId("molecule-name")).toHaveText("methanol");

  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("menuitem", { name: /Save to My molecules/ }).click();
  await page
    .getByTestId("save-dialog")
    .getByRole("button", { name: "Save" })
    .click();
  await expect(page.getByTestId("toast")).toContainText("My molecules");

  // Starting again numbers from 1
  await page.getByRole("button", { name: "New molecule" }).click();
  await expect(
    page.getByTestId("start-screen").getByTestId("saved-list"),
  ).toContainText("methanol");
  await page
    .getByTestId("start-screen")
    .getByRole("button", { name: "Carbon", exact: true })
    .click();
  await expect(page.getByTestId("formula")).toHaveText("CH4");

  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Attach a molecule…" }).click();
  const dialog = page.getByTestId("library-dialog");
  await expect(dialog).toContainText("Attach a molecule to carbon");
  await dialog.getByRole("button", { name: /^methanol/ }).click();

  // Methanol arrives as C2–O3 beside the carbon; Escape puts it away
  const banner = page.getByTestId("choose-banner");
  await expect(banner).toContainText("Click the atom on the new molecule");
  await atomPosition(page, 3);
  await page.keyboard.press("Escape");
  await expect(banner).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => window.experience!.world.screenPosition(3)))
    .toBeNull();

  // Again, this time bonding through the oxygen: methoxymethane
  await clickAtom(page, 1);
  await menu.getByRole("button", { name: "Attach a molecule…" }).click();
  await dialog.getByRole("button", { name: /^methanol/ }).click();
  await clickAtom(page, 3);
  await expect(banner).toBeHidden();
  await expect(page.getByTestId("formula")).toHaveText("C2H6O");
  await expect(page.getByTestId("molecule-name")).toHaveText("methoxymethane");

  // One undo step
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("formula")).toHaveText("CH4");
});

test("previews and attaches in realistic mode too", async ({ page }) => {
  // Propan-2-ol: C1, C2 (centre), C4, O6
  await open(page, "/?demo=propan2ol");
  await page.getByRole("button", { name: "Display mode" }).click();
  await page.getByRole("menuitemradio", { name: "Realistic" }).click();
  const status = page.getByTestId("shape-status");
  await expect(status).toBeHidden({ timeout: 20_000 });

  await clickAtom(page, 1);
  await page
    .getByTestId("atom-menu")
    .getByRole("button", { name: "Attach a molecule…" })
    .click();
  await openSection(page.getByTestId("library-dialog"));
  await page
    .getByTestId("library-dialog")
    .getByRole("button", { name: /^Ethanol/ })
    .click();
  await expect(page.getByTestId("choose-banner")).toBeVisible();
  // The incoming molecule gets its own realistic shape
  await expect(status).toBeHidden({ timeout: 20_000 });
  await expect(page.getByText("Couldn't calculate")).toHaveCount(0);
});
