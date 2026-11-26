import { expect, test } from "@playwright/test";
import { open } from "./helpers";

test("builds a typed condensed formula from the start screen", async ({
  page,
}) => {
  await open(page, "/", {}, { startWith: null });
  const start = page.getByTestId("start-screen");

  await start.getByTestId("formula-input").fill("CH3COOH");
  await start.getByTestId("formula-input").press("Enter");

  await expect(start).toBeHidden();
  await expect(page.getByTestId("formula")).toHaveText("C2H4O2");
  await expect(page.getByTestId("molecule-name")).toHaveText("acetic acid");
});

test("builds the best-known compound for a molecular formula", async ({
  page,
}) => {
  await open(page, "/", {}, { startWith: null });
  await page.route("**/compound/fastformula/C4H10/**", (route) =>
    route.fulfill({
      json: {
        PropertyTable: {
          Properties: [{ CID: 7843, SMILES: "CCCC", Title: "Butane" }],
        },
      },
    }),
  );

  const start = page.getByTestId("start-screen");
  await start.getByTestId("formula-input").fill("C4H10");
  await start.getByTestId("formula-build").click();

  await expect(page.getByTestId("formula")).toHaveText("C4H10");
  await expect(page.getByTestId("molecule-name")).toHaveText("butane");
  await expect(page.getByTestId("toast")).toContainText(
    "Butane: the best-known compound that is C4H10",
  );
});

test("says when nothing matches", async ({ page }) => {
  await open(page, "/", {}, { startWith: null });
  const start = page.getByTestId("start-screen");

  await start.getByTestId("formula-input").fill("xyzzy");
  await start.getByTestId("formula-build").click();

  await expect(page.getByTestId("toast")).toContainText(
    "Couldn't find a molecule for “xyzzy”",
  );
  await expect(start).toBeVisible();
});

test("a library search with no matches offers to build it", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Library" }).click();
  const dialog = page.getByTestId("library-dialog");

  await dialog.getByTestId("library-search").fill("(CH3)2CHOH");
  await expect(dialog.getByTestId("library-no-matches")).toBeVisible();
  await expect(dialog.getByTestId("formula-input")).toHaveValue("(CH3)2CHOH");
  await dialog.getByTestId("formula-build").click();

  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("formula")).toHaveText("C3H8O");
  await expect(page.getByTestId("molecule-name")).toHaveText("propan-2-ol");
});
