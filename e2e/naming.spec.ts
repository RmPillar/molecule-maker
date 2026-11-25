import { expect, test } from "@playwright/test";
import { clickAtom, clickBond, open } from "./helpers";

test("the name and formula update as the molecule is built", async ({
  page,
}) => {
  await open(page);
  const name = page.getByTestId("molecule-name");
  const formula = page.getByTestId("formula");
  const atomMenu = page.getByTestId("atom-menu");

  await expect(name).toHaveText("methane");
  await expect(formula).toHaveText("CH4");

  // C1 → C2 → O4
  await clickAtom(page, 1);
  await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
  await atomMenu.getByRole("button", { name: "Carbon" }).click();
  await expect(name).toHaveText("ethane");

  await clickAtom(page, 2);
  await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
  await atomMenu.getByRole("button", { name: "Oxygen" }).click();
  await expect(name).toHaveText("ethanol");
  await expect(formula).toHaveText("C2H6O");

  // C=O makes it acetaldehyde
  await clickBond(page, 2, 4);
  await page
    .getByTestId("bond-menu")
    .getByRole("button", { name: /Double/ })
    .click();
  await expect(name).toHaveText("acetaldehyde");
  await expect(formula).toHaveText("C2H4O");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(name).toHaveText("ethanol");
});
