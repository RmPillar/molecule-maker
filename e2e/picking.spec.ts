import { expect, test, type Page } from "@playwright/test";
import type { SelectEvent } from "../src/render/Picking";
import { atomPosition, open } from "./helpers";

declare global {
  interface Window {
    selections?: SelectEvent[];
  }
}

// Ethanoic acid: atom 1 is the methyl carbon, atom 2 the carboxyl carbon
async function load(page: Page) {
  await open(page, "/?demo=ethanoicAcid");
  await page.evaluate(() => {
    window.selections = [];
    window.experience!.world.picking.on("select", (event) =>
      window.selections!.push(event),
    );
  });
}

// Waits for the camera and atoms to stop moving
const screenPosition = atomPosition;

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

test("hover highlights fade in and out rather than switching", async ({
  page,
}) => {
  await load(page);
  const atom = await screenPosition(page, 2);
  const highlight = () =>
    page.evaluate(
      () =>
        (
          window.experience!.world.view.pickables()[1]!.userData.highlight as {
            value: number;
          }
        ).value,
    );
  const materialId = () =>
    page.evaluate(
      () =>
        (
          window.experience!.world.view.pickables()[1] as unknown as {
            material: { id: number };
          }
        ).material.id,
    );
  const before = await materialId();

  await page.mouse.move(atom.x, atom.y);
  await expect.poll(highlight).toBe(1);
  // Same material throughout: the shader fades by the highlight amount
  expect(await materialId()).toBe(before);

  await page.mouse.move(5, 300);
  await expect.poll(highlight).toBe(0);
});

test("the hover highlight is a steady colour, not a pulse", async ({
  page,
}) => {
  await open(page, "/?demo=hexane");
  const { x, y } = await atomPosition(page, 4);
  await page.mouse.move(x, y);
  // Let the fade-in finish
  await page.waitForTimeout(500);

  const clip = { x: x - 6, y: y - 6, width: 12, height: 12 };
  const shots = new Set<string>();
  for (let i = 0; i < 4; i++) {
    shots.add((await page.screenshot({ clip })).toString("base64"));
    await page.waitForTimeout(250);
  }
  expect(shots.size).toBe(1);
});
