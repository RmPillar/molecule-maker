import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { open } from "./helpers";

test("starts from the library and survives a reload", async ({ page }) => {
  await open(page, "/", {}, { startWith: null });
  const start = page.getByTestId("start-screen");
  await expect(start).toBeVisible();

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
    version: 1,
    name: "propan-2-one",
  });

  // Start again, then open the saved file
  await page.getByRole("button", { name: "New molecule" }).click();
  await expect(page.getByTestId("start-screen")).toBeVisible();

  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open" }).click();
  await (await choosing).setFiles(path);

  await expect(page.getByTestId("molecule-name")).toHaveText("propan-2-one");
  await expect(page.getByTestId("toast")).toContainText("Opened");
});

test("explains why a file can't be opened", async ({ page }) => {
  await open(page);
  // Let the start screen finish leaving before using the shortcut
  await expect(page.getByTestId("start-screen")).toBeHidden();
  await expect(page.getByTestId("molecule-name")).toHaveText("methane");

  const choosing = page.waitForEvent("filechooser");
  // Playwright enables chooser interception asynchronously; an instant
  // keypress can beat it, so make one round-trip to the page first
  await page.evaluate(() => 0);
  await page.keyboard.press("ControlOrMeta+o");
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
  await expect(page.getByTestId("toast")).toHaveText(
    /Saved methane to My molecules/,
  );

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
  const aminoAcids = dialog.locator('[data-library-group="amino-acids"]');
  await expect(aminoAcids).toContainText("Amino acids");

  await aminoAcids.getByRole("button", { name: /^Glycine/ }).click();
  await expect(page.getByTestId("formula")).toHaveText("C2H5NO2");
  await expect(page.getByTestId("molecule-name")).toHaveText(
    "aminoacetic acid",
  );
});
