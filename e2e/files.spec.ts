import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { open, openSection } from "./helpers";

test("starts from the library and survives a reload", async ({ page }) => {
  await open(page, "/", {}, { startWith: null });
  const start = page.getByTestId("start-screen");
  await expect(start).toBeVisible();

  await openSection(start);
  await start.getByRole("button", { name: /Ethanol/ }).click();
  await expect(start).toBeHidden();
  await expect(page.getByTestId("molecule-name")).toHaveText("ethanol");
  await expect(page.getByTestId("formula")).toHaveText("C2H6O");

  // Autosave restores it after a refresh, without the start screen flashing up
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: "commit" });
  let startScreenShown = false;
  for (let i = 0; i < 30; i++) {
    startScreenShown ||= (await page.getByTestId("start-screen").count()) > 0;
    await page.waitForTimeout(20);
  }
  expect(startScreenShown).toBe(false);
  await expect(page.getByTestId("molecule-name")).toHaveText("ethanol");
});

test("the library dialog replaces the molecule, and undo brings it back", async ({
  page,
}) => {
  await open(page);
  await expect(page.getByTestId("molecule-name")).toHaveText("methane");

  await page.getByRole("button", { name: "Library" }).click();
  const dialog = page.getByTestId("library-dialog");
  await openSection(dialog);
  await dialog.getByRole("button", { name: /Benzene/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("molecule-name")).toHaveText("benzene");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("molecule-name")).toHaveText("methane");
});

test("Escape closes the library dialog", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Library" }).click();
  await expect(page.getByTestId("library-dialog")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("library-dialog")).toBeHidden();
});

test("saves to a file and opens it again", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Library" }).click();
  await openSection(page.getByTestId("library-dialog"));
  await page
    .getByTestId("library-dialog")
    .getByRole("button", { name: /Propanone/ })
    .click();
  await expect(page.getByTestId("molecule-name")).toHaveText("propan-2-one");

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("menuitem", { name: /Download file/ }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("propan-2-one.molecule.json");
  const path = await download.path();
  const saved = JSON.parse(await readFile(path, "utf8"));
  expect(saved).toMatchObject({
    format: "molecule-maker",
    version: 3,
    name: "propan-2-one",
  });

  // Start again, then open the saved file
  await page.getByRole("button", { name: "New molecule" }).click();
  await expect(page.getByTestId("start-screen")).toBeVisible();

  await page.getByRole("button", { name: "Library", exact: true }).click();
  const choosing = page.waitForEvent("filechooser");
  await page
    .getByTestId("library-dialog")
    .getByRole("button", { name: "Open a file…" })
    .click();
  await (await choosing).setFiles(path);
  await expect(page.getByTestId("library-dialog")).toBeHidden();

  await expect(page.getByTestId("molecule-name")).toHaveText("propan-2-one");
  await expect(page.getByTestId("toast")).toContainText("Opened");
});

test("explains why a file can't be opened", async ({ page }) => {
  await open(page);
  // Let the start screen finish leaving before using the shortcut
  await expect(page.getByTestId("start-screen")).toBeHidden();
  await expect(page.getByTestId("molecule-name")).toHaveText("methane");

  // ⌘O opens the library, which offers files too
  await page.keyboard.press("ControlOrMeta+o");
  const choosing = page.waitForEvent("filechooser");
  await page
    .getByTestId("library-dialog")
    .getByRole("button", { name: "Open a file…" })
    .click();
  await (
    await choosing
  ).setFiles({
    name: "shopping.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"eggs": 6}'),
  });

  await expect(page.getByTestId("toast")).toContainText(
    "Couldn't open shopping.json: This isn't a Molecule Maker file.",
  );
  await expect(page.getByTestId("molecule-name")).toHaveText("methane");
});

test("remembers the display mode", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Display mode" }).click();
  await page.getByRole("menuitemradio", { name: "Realistic" }).click();
  await page.reload();

  await page.getByRole("button", { name: "Display mode" }).click();
  await expect(
    page.getByRole("menuitemradio", { name: "Realistic" }),
  ).toHaveAttribute("aria-checked", "true");
});

test("saves to My molecules without downloading", async ({ page }) => {
  await open(page);
  let downloaded = false;
  page.on("download", () => (downloaded = true));

  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("menuitem", { name: /Save to My molecules/ }).click();
  await page
    .getByTestId("save-dialog")
    .getByRole("button", { name: "Save" })
    .click();
  await expect(page.getByTestId("toast")).toHaveText(
    /Saved methane to My molecules/,
  );
  await expect(page.getByRole("menu", { name: "Save" })).toBeHidden();

  await page.getByRole("button", { name: "Library", exact: true }).click();
  await expect(
    page.getByTestId("library-dialog").getByTestId("saved-list"),
  ).toContainText("methane");
  expect(downloaded).toBe(false);
});

test("the library's backdrop fades in without scaling", async ({ page }) => {
  await open(page);
  const transforms = await page.evaluate(async () => {
    document.querySelector<HTMLElement>('nav [aria-label="Library"]')!.click();
    // A couple of frames into the opening animation
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 40)));
    const dialog = document.querySelector('[role="dialog"]')!;
    return {
      backdrop: getComputedStyle(dialog.parentElement!).transform,
      panel: getComputedStyle(dialog).transform,
    };
  });

  expect(transforms.backdrop).toBe("none");
  expect(transforms.panel).not.toBe("none");
});

test("⌘S saves to My molecules and ⇧⌘S downloads", async ({ page }) => {
  await open(page);
  await page.evaluate(() => 0);

  await page.keyboard.press("ControlOrMeta+s");
  // Enter in the name field saves
  await expect(page.getByTestId("save-dialog")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("toast")).toHaveText(
    /Saved methane to My molecules/,
  );

  // Shortcuts are ignored while typing, so let the dialog finish closing
  await expect(page.getByTestId("save-dialog")).toBeHidden();
  const downloading = page.waitForEvent("download");
  await page.keyboard.press("ControlOrMeta+Shift+s");
  expect((await downloading).suggestedFilename()).toBe("methane.molecule.json");
});

test("the library has biological molecules in their own sections", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Library", exact: true }).click();
  const dialog = page.getByTestId("library-dialog");
  const everyday = dialog.locator('[data-library-group="everyday"]');
  const aminoAcids = dialog.locator('[data-library-group="amino-acids"]');
  const header = (section: typeof everyday) =>
    section.locator("button[aria-expanded]");

  // Sections are accordions, all closed to start with
  await expect(header(everyday)).toHaveAttribute("aria-expanded", "false");
  await expect(header(aminoAcids)).toHaveAttribute("aria-expanded", "false");
  await expect(header(aminoAcids)).toContainText("Amino acids");
  const glycine = aminoAcids.getByRole("button", { name: /^Glycine/ });
  await expect(glycine).toBeHidden();

  await header(aminoAcids).click();
  await expect(header(aminoAcids)).toHaveAttribute("aria-expanded", "true");
  // Each card shows the molecule's structure
  await expect(
    glycine.getByTestId("card-diagram").locator("svg"),
  ).toBeVisible();

  await glycine.click();
  await expect(page.getByTestId("formula")).toHaveText("C2H5NO2");
  await expect(page.getByTestId("molecule-name")).toHaveText(
    "aminoacetic acid",
  );
});

test("names and describes a saved molecule, and edits it in the library", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("menuitem", { name: /Save to My molecules/ }).click();

  const dialog = page.getByTestId("save-dialog");
  const name = dialog.getByLabel("Name");
  await expect(name).toHaveValue("methane");
  await name.fill("Marsh gas");
  await dialog.getByLabel(/Description/).fill("Bubbles up from bogs");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("toast")).toHaveText(
    /Saved Marsh gas to My molecules/,
  );

  await page.getByRole("button", { name: "Library", exact: true }).click();
  const library = page.getByTestId("library-dialog");
  const card = library.getByTestId("saved-list").getByRole("listitem");
  await expect(card).toContainText("Marsh gas");
  await expect(card).toContainText("Bubbles up from bogs");

  // Edit from the library; Escape and Cancel leave it as it was
  await card.getByRole("button", { name: "Edit Marsh gas" }).click();
  await expect(dialog).toContainText("Edit saved molecule");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(library).toBeVisible();

  await card.getByRole("button", { name: "Edit Marsh gas" }).click();
  await dialog.getByLabel("Name").fill("Methane");
  await dialog.getByLabel(/Description/).fill("");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(card).toContainText("Methane");
  await expect(card.getByTestId("saved-description")).toHaveCount(0);

  // An empty name can't be saved
  await card.getByRole("button", { name: "Edit Methane" }).click();
  await dialog.getByLabel("Name").fill("  ");
  await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
});

test("searches the library by name", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("menuitem", { name: /Save to My molecules/ }).click();
  await page.getByTestId("save-dialog").getByLabel("Name").fill("Swamp gas");
  await page
    .getByTestId("save-dialog")
    .getByRole("button", { name: "Save" })
    .click();

  await page.getByRole("button", { name: "Library", exact: true }).click();
  const dialog = page.getByTestId("library-dialog");
  const search = dialog.getByTestId("library-search");
  // Focused, ready to type
  await expect(search).toBeFocused();

  await page.keyboard.type("gluc");
  const cards = dialog.getByRole("listitem");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Glucose");
  await expect(dialog).not.toContainText("My molecules");

  await search.fill("SWAMP");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Swamp gas");
  await expect(dialog).not.toContainText("Starter molecules");

  await search.fill("unobtainium");
  await expect(dialog.getByTestId("library-no-matches")).toHaveText(
    "No molecules match “unobtainium”.",
  );

  // Escape clears the search, then closes
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  // Searching opened the sections; clearing it puts them back as they were
  await expect(dialog.getByRole("button", { name: /^Benzene/ })).toBeHidden();
  await expect(dialog.getByRole("button", { name: /^Glucose/ })).toBeHidden();
  await expect(dialog.getByText("Starter molecules")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
