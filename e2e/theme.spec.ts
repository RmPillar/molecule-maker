import { expect, test } from "@playwright/test";
import { open } from "./helpers";

const theme = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.dataset.theme);

async function pickTheme(page: import("@playwright/test").Page, name: string) {
  await page.getByRole("button", { name: "Theme" }).click();
  await page.getByRole("menuitemradio", { name }).click();
}

test("follows the system theme in Auto, and can be overridden", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);
  await expect.poll(() => theme(page)).toBe("dark");

  // Auto follows changes as they happen
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => theme(page)).toBe("light");

  // Light theme: light menus
  const toolbar = page.getByRole("navigation", { name: "Tools" });
  await expect(toolbar).toHaveCSS("background-color", "rgb(255, 255, 255)");

  await pickTheme(page, "Dark");
  await expect.poll(() => theme(page)).toBe("dark");
  // Colours fade across rather than switching
  const html = page.locator("html");
  const midway = await html.evaluate(
    () => getComputedStyle(document.documentElement).backgroundColor,
  );
  expect(midway).not.toBe("rgb(58, 58, 64)");
  await expect(html).toHaveCSS("background-color", "rgb(58, 58, 64)");
  await expect(toolbar).not.toHaveCSS("background-color", "rgb(255, 255, 255)");

  // Remembered, and still overrides the system setting
  await page.reload();
  await page.waitForFunction(() => window.experience !== undefined);
  await expect.poll(() => theme(page)).toBe("dark");

  await pickTheme(page, "Auto");
  await expect.poll(() => theme(page)).toBe("light");
});
