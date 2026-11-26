import { expect, test } from "@playwright/test";
import { clickAtom, clickBond, open } from "./helpers";

test("picks R or S for a stereocentre, and the name and lookup follow", async ({
  page,
}) => {
  // L-alanine's stereo SMILES as the app writes it
  await open(page, "/", {
    "C[C@@H](C(O)=O)N": {
      cid: 5950,
      title: "L-Alanine",
      iupacName: "(2S)-2-aminopropanoic acid",
    },
  });
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await page.getByTestId("library-search").fill("alanine");
  await page
    .getByTestId("library-dialog")
    .getByRole("button", { name: /^Alanine/ })
    .click();

  const name = page.getByTestId("molecule-name");
  await expect(name).toHaveText("(2S)-2-aminopropanoic acid");
  await expect(page.getByTestId("compound-title")).toHaveText("L-Alanine");

  // Alanine arrives after the starting carbon: its α-carbon is atom 3
  const menu = page.getByTestId("atom-menu");
  const choice = menu.getByTestId("stereo-choice");
  await clickAtom(page, 3);
  await expect(choice).toContainText("Set to S");
  await expect(
    choice.getByRole("radio", { name: "S", exact: true }),
  ).toHaveAttribute("aria-checked", "true");

  await choice.getByRole("radio", { name: "R", exact: true }).click();
  await expect(name).toHaveText("(2R)-2-aminopropanoic acid");
  // D-alanine isn't in the fake PubChem
  await expect(page.getByTestId("lookup")).toContainText("Not in PubChem");

  await clickAtom(page, 3);
  await choice.getByRole("radio", { name: "Not set" }).click();
  await expect(name).toHaveText("2-aminopropanoic acid");

  // Undo goes back to R
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(name).toHaveText("(2R)-2-aminopropanoic acid");

  // A carbon that isn't a stereocentre has no choice
  await clickAtom(page, 2);
  await expect(menu).toBeVisible();
  await expect(menu.getByTestId("stereo-choice")).toHaveCount(0);
});

test("picks E or Z for a double bond", async ({ page }) => {
  // Butane's skeleton: C1–C2–C4–C6, bonds 3, 5, 7
  await open(page);
  const atomMenu = page.getByTestId("atom-menu");
  for (const id of [1, 2, 4]) {
    await clickAtom(page, id);
    await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
    await atomMenu.getByRole("button", { name: "Carbon" }).click();
  }
  const name = page.getByTestId("molecule-name");
  await expect(name).toHaveText("butane");

  const bondMenu = page.getByTestId("bond-menu");
  await clickBond(page, 2, 4);
  // A single bond can't be E or Z
  await expect(bondMenu.getByTestId("stereo-choice")).toHaveCount(0);
  await bondMenu.locator('[data-order="2"]').click();
  await expect(name).toHaveText("but-2-ene");

  await clickBond(page, 2, 4);
  const choice = bondMenu.getByTestId("stereo-choice");
  await expect(choice).toContainText("Not set");
  await choice.getByRole("radio", { name: "Z", exact: true }).click();
  await expect(name).toHaveText("(2Z)-but-2-ene");

  await clickBond(page, 2, 4);
  await choice.getByRole("radio", { name: "E", exact: true }).click();
  await expect(name).toHaveText("(2E)-but-2-ene");
});
