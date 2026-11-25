import { expect, test, type Page } from "@playwright/test";
import type Experience from "../src/render/Experience";
import type { SelectEvent } from "../src/render/Picking";

declare global {
  interface Window {
    experience?: Experience;
    selections?: SelectEvent[];
  }
}

// Ethanoic acid: atom 1 is the methyl carbon, atom 2 the carboxyl carbon
async function load(page: Page) {
  await page.goto("/?demo=ethanoicAcid");
  await page.waitForFunction(() => window.experience !== undefined);
  // Let the initial camera fit settle
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    window.selections = [];
    window.experience!.world.picking.on("select", (event) =>
      window.selections!.push(event),
    );
  });
}

const screenPosition = (page: Page, atomId: number) =>
  page.evaluate((id) => window.experience!.world.screenPosition(id)!, atomId);

const cursor = (page: Page) =>
  page.locator("canvas").evaluate((c) => c.style.cursor);

test("hovering an atom shows a pointer, empty space doesn't", async ({
  page,
}) => {
  await load(page);
  const atom = await screenPosition(page, 1);

  await page.mouse.move(atom.x, atom.y);
  await expect.poll(() => cursor(page)).toBe("pointer");

  await page.mouse.move(5, 300);
  await expect.poll(() => cursor(page)).toBe("");
});

test("hovering the middle of a bond shows a pointer", async ({ page }) => {
  await load(page);
  const a = await screenPosition(page, 1);
  const b = await screenPosition(page, 2);

  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await expect.poll(() => cursor(page)).toBe("pointer");
});

test("clicking reports what was clicked", async ({ page }) => {
  await load(page);
  const atom = await screenPosition(page, 2);

  await page.mouse.click(atom.x, atom.y);
  await page.mouse.click(5, 300);

  const selections = await page.evaluate(() => window.selections!);
  expect(selections.map((s) => s.target)).toEqual([
    { kind: "atom", id: 2 },
    null,
  ]);
});

test("dragging to orbit doesn't count as a click", async ({ page }) => {
  await load(page);
  const atom = await screenPosition(page, 2);

  await page.mouse.move(atom.x, atom.y);
  await page.mouse.down();
  await page.mouse.move(atom.x + 80, atom.y + 40, { steps: 5 });
  await page.mouse.up();

  expect(await page.evaluate(() => window.selections!)).toEqual([]);
});
