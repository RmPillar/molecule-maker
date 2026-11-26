import { expect, test, type Page } from "@playwright/test";
import { atomPosition, open } from "./helpers";

// Text on each bond showing its length, by bond id
const shown = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(window.experience!.world.view.shownMeasures()),
  );

async function setMeasure(page: Page, option: "Off" | "On hover" | "Always") {
  await page.getByRole("button", { name: "Bond lengths" }).click();
  await page.getByRole("menuitemradio", { name: option }).click();
}

test("labels every bond with its realistic length", async ({ page }) => {
  // Hexane: C1–C2–C4–C6–C8–C10 (bonds 3–11), then 14 C–H bonds
  await open(page, "/?demo=hexane");
  await setMeasure(page, "Always");

  // The simple layout spaces atoms by covalent radii, but the labels give
  // MMFF94's lengths
  await expect
    .poll(async () => Object.keys(await shown(page)))
    .toHaveLength(19);
  const lengths = Object.entries(await shown(page)).map(
    ([id, text]) => [Number(id), parseFloat(text)] as const,
  );
  for (const [id, length] of lengths) {
    if (id <= 11) {
      expect(length).toBeGreaterThan(1.5);
      expect(length).toBeLessThan(1.56);
    } else {
      expect(length).toBeGreaterThan(1.07);
      expect(length).toBeLessThan(1.12);
    }
  }

  await setMeasure(page, "Off");
  await expect.poll(() => shown(page)).toEqual({});
});

test("shows a bond's length while pointing at it", async ({ page }) => {
  await open(page, "/?demo=hexane");
  await setMeasure(page, "On hover");
  await expect.poll(() => shown(page)).toEqual({});

  const a = await atomPosition(page, 1);
  const b = await atomPosition(page, 2);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await expect
    .poll(async () => Object.values(await shown(page)))
    .toEqual([expect.stringMatching(/^1\.5\d Å$/)]);

  await page.mouse.move(5, 300);
  await expect.poll(() => shown(page)).toEqual({});
});

test("remembers the setting across a reload", async ({ page }) => {
  await open(page, "/?demo=hexane");
  await setMeasure(page, "Always");
  await page.reload();

  await page.getByRole("button", { name: "Bond lengths" }).click();
  await expect(
    page.getByRole("menuitemradio", { name: "Always" }),
  ).toHaveAttribute("aria-checked", "true");
});
