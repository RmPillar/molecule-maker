import { expect, test } from "@playwright/test";
import { open } from "./helpers";

test("collapses the info panel to name, formula and mass, and remembers it", async ({
  page,
}) => {
  await open(page, "/?demo=propan2ol");
  const panel = page.getByTestId("info-panel");
  const details = page.getByTestId("info-details");
  const toggle = page.getByTestId("info-toggle");

  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // Measure once the lookup has settled, so the content isn't still changing
  await expect(page.getByTestId("lookup")).toContainText("Not in PubChem");
  await page.waitForTimeout(400);
  const openHeight = (await panel.boundingBox())!.height;

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("lookup")).toBeHidden();
  await expect(page.getByTestId("molecule-name")).toHaveText("propan-2-ol");
  await expect(page.getByTestId("formula")).toHaveText("C3H8O");
  await expect
    .poll(async () => (await details.boundingBox())?.height ?? 0)
    .toBe(0);
  expect((await panel.boundingBox())!.height).toBeLessThan(openHeight);

  await page.reload();
  await expect(page.getByTestId("info-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByTestId("lookup")).toBeHidden();

  await page.getByTestId("info-toggle").click();
  await expect(page.getByTestId("lookup")).toBeVisible();
  await expect
    .poll(async () => (await panel.boundingBox())!.height)
    .toBeCloseTo(openHeight, 0);
});

test("scrolls a long description inside the panel, keeping the name in view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "/", {
    C: {
      cid: 297,
      title: "Methane",
      iupacName: "methane",
      description: "Methane is a one-carbon compound. ".repeat(60),
    },
  });
  const panel = page.getByTestId("info-panel");
  const details = page.getByTestId("info-details");
  await expect(page.getByTestId("compound-description")).toBeVisible();
  await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);
  await page.waitForTimeout(400);

  // The panel stops at its 400px max height and the details scroll instead
  const box = (await panel.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(16);
  expect(box.y + box.height).toBeLessThanOrEqual(800);
  expect(box.height).toBeLessThanOrEqual(400);
  const scroll = await details.evaluate((el) => ({
    client: el.clientHeight,
    content: el.scrollHeight,
  }));
  expect(scroll.content).toBeGreaterThan(scroll.client);

  await details.hover();
  await page.mouse.wheel(0, 2000);
  await expect
    .poll(() => details.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await expect(page.getByTestId("molecule-name")).toBeInViewport();

  // Scrolled text clips above the panel's bottom padding, not at its edge
  const detailsBox = (await details.boundingBox())!;
  expect(box.y + box.height - (detailsBox.y + detailsBox.height)).toBeCloseTo(
    17, // padding plus the 1px border
    0,
  );
});

test("draws its own structure diagram, even for unknown molecules", async ({
  page,
}) => {
  await open(page, "/?demo=propan2ol");
  await expect(page.getByTestId("lookup")).toContainText("Not in PubChem");

  const diagram = page.getByTestId("structure-diagram");
  await expect(diagram).toBeVisible();
  await expect(diagram).toHaveAttribute(
    "aria-label",
    "Structure diagram of propan-2-ol",
  );
  // The hydroxyl's O is labelled; carbons are just corners
  await expect(diagram.locator("text").filter({ hasText: /^O$/ })).toHaveCount(
    1,
  );
  // Scaled up to use the space: well over PubChem's old 96px thumbnail
  const box = (await diagram.locator("svg").boundingBox())!;
  expect(box.width).toBeGreaterThan(100);
});
