import { expect, test, type Page } from "@playwright/test";
import { clickAtom, open, openSection } from "./helpers";

const unsaved = (page: Page) => page.getByTestId("unsaved-dialog");
const newMolecule = (page: Page) =>
  page.getByRole("button", { name: "New molecule" }).click();

async function replaceAtom(page: Page, id: number, element: string) {
  await clickAtom(page, id);
  const menu = page.getByTestId("atom-menu");
  await menu.getByRole("button", { name: "Replace atom" }).click();
  await menu.getByRole("button", { name: element }).click();
}

async function openFromLibrary(page: Page, name: RegExp) {
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await openSection(page.getByTestId("library-dialog"));
  await page
    .getByTestId("library-dialog")
    .getByRole("button", { name })
    .first()
    .click();
}

async function saveInDialog(page: Page, name?: string) {
  const dialog = page.getByTestId("save-dialog");
  if (name) {
    await dialog.getByLabel("Name").fill(name);
  }
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
}

test("a molecule built from scratch can be saved before starting again", async ({
  page,
}) => {
  // C1, then O2: methanol
  await open(page);
  await clickAtom(page, 1);
  const menu = page.getByTestId("atom-menu");
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Oxygen" }).click();

  await newMolecule(page);
  await expect(unsaved(page)).toContainText("This molecule isn't saved yet.");
  await expect(
    unsaved(page).getByRole("button", { name: /Save changes/ }),
  ).toHaveCount(0);
  await unsaved(page)
    .getByRole("button", { name: "Save to My molecules…" })
    .click();
  await expect(page.getByTestId("save-dialog").getByLabel("Name")).toHaveValue(
    "methanol",
  );
  await saveInDialog(page);

  await expect(page.getByTestId("start-screen")).toBeVisible();
  await expect(
    page.getByTestId("start-screen").getByTestId("saved-list"),
  ).toContainText("methanol");
});

test("an edited starter molecule offers saving as new; Cancel and Don't save work", async ({
  page,
}) => {
  await open(page);
  // Ethanol arrives as C2, C3, O4 and its hydrogens
  await openFromLibrary(page, /^Ethanol/);
  await expect(page.getByTestId("formula")).toHaveText("C2H6O");

  // Unchanged: no question
  await newMolecule(page);
  await expect(unsaved(page)).toBeHidden();
  await expect(page.getByTestId("start-screen")).toBeVisible();

  await page
    .getByTestId("start-screen")
    .getByRole("button", { name: "Carbon", exact: true })
    .click();
  await openFromLibrary(page, /^Ethanol/);
  await replaceAtom(page, 4, "Sulfur");
  await expect(page.getByTestId("formula")).toHaveText("C2H6S");

  await newMolecule(page);
  await expect(unsaved(page)).toContainText(
    "You've changed Ethanol from the starter molecules",
  );
  await unsaved(page).getByRole("button", { name: "Cancel" }).click();
  await expect(unsaved(page)).toBeHidden();
  await expect(page.getByTestId("formula")).toHaveText("C2H6S");

  await newMolecule(page);
  await unsaved(page).getByRole("button", { name: "Don't save" }).click();
  await expect(page.getByTestId("start-screen")).toBeVisible();
});

test("an edited molecule from My molecules can be saved over or saved as new", async ({
  page,
}) => {
  // C1–O2, saved as "Mine"
  await open(page);
  await clickAtom(page, 1);
  const menu = page.getByTestId("atom-menu");
  await menu.getByRole("button", { name: "Add atom or ring" }).click();
  await menu.getByRole("button", { name: "Oxygen" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("menuitem", { name: /Save to My molecules/ }).click();
  await saveInDialog(page, "Mine");

  // Saved, so nothing to ask
  await newMolecule(page);
  await expect(unsaved(page)).toBeHidden();

  // Reopened from My molecules (ids start again at 1): make it a thiol
  await page
    .getByTestId("start-screen")
    .getByRole("button", { name: /^Mine/ })
    .click();
  await replaceAtom(page, 2, "Sulfur");
  await newMolecule(page);
  await expect(unsaved(page)).toContainText(
    "You've changed “Mine” since you opened it.",
  );
  await unsaved(page)
    .getByRole("button", { name: "Save changes to “Mine”" })
    .click();
  await expect(page.getByTestId("toast")).toHaveText(/Saved changes to Mine/);
  const savedList = page.getByTestId("start-screen").getByTestId("saved-list");
  await expect(savedList.getByRole("listitem")).toHaveCount(1);
  await expect(savedList).toContainText("CH4S");

  // Again, this time keeping the original and saving a copy
  await savedList.getByRole("button", { name: /^Mine/ }).click();
  await replaceAtom(page, 2, "Oxygen");
  await newMolecule(page);
  await unsaved(page)
    .getByRole("button", { name: "Save as a new molecule…" })
    .click();
  await saveInDialog(page, "Mine again");

  await expect(savedList.getByRole("listitem")).toHaveCount(2);
  await expect(savedList).toContainText("Mine again");
  await expect(savedList).toContainText("CH4S");
});
