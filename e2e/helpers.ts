import { expect, type Locator, type Page } from "@playwright/test";
import type Experience from "../src/render/Experience";

declare global {
  interface Window {
    experience?: Experience;
  }
}

export interface FakeCompound {
  cid: number;
  title: string;
  iupacName: string;
  description?: string;
}

/**
 * Answers PubChem requests locally so tests never hit the real service.
 * `known` maps SMILES (as our app writes them) to compounds; anything else
 * is "not found".
 */
export async function fakePubChem(
  page: Page,
  known: Record<string, FakeCompound> = {},
) {
  const byCid = new Map(Object.values(known).map((c) => [c.cid, c]));

  await page.route("https://pubchem.ncbi.nlm.nih.gov/**", async (route) => {
    const url = decodeURIComponent(route.request().url());
    const smiles = url.match(/compound\/smiles\/(.+)\/cids/)?.[1];
    const cid = Number(url.match(/compound\/cid\/(\d+)/)?.[1]);
    const compound = byCid.get(cid);

    if (smiles !== undefined) {
      await route.fulfill({
        json: { IdentifierList: { CID: [known[smiles]?.cid ?? 0] } },
      });
    } else if (compound && url.includes("/property/")) {
      await route.fulfill({
        json: {
          PropertyTable: {
            Properties: [
              {
                CID: cid,
                Title: compound.title,
                IUPACName: compound.iupacName,
              },
            ],
          },
        },
      });
    } else if (compound && url.includes("/description/")) {
      await route.fulfill({
        json: {
          InformationList: {
            Information: compound.description
              ? [
                  {
                    CID: cid,
                    Description: compound.description,
                    DescriptionSourceName: "ChEBI",
                  },
                ]
              : [],
          },
        },
      });
    } else {
      await route.fulfill({ status: 404, json: {} });
    }
  });
}

/**
 * Loads the app with PubChem faked. Without a demo in the URL the app opens
 * on the start screen; by default this picks a carbon there so tests start
 * from a single atom (`startWith: null` leaves the start screen showing).
 */
export async function open(
  page: Page,
  path = "/",
  known: Record<string, FakeCompound> = {},
  { startWith = "Carbon" as string | null } = {},
) {
  await fakePubChem(page, known);
  await page.goto(path);
  await page.waitForFunction(() => window.experience !== undefined);
  if (startWith && !path.includes("demo=")) {
    await page
      .getByTestId("start-screen")
      .getByRole("button", { name: startWith, exact: true })
      .click();
  }
}

/** Screen position of an atom once its animation has settled */
export async function atomPosition(page: Page, atomId: number) {
  let previous = { x: NaN, y: NaN };
  await expect
    .poll(
      async () => {
        const current = await page.evaluate(
          (id) => window.experience!.world.screenPosition(id),
          atomId,
        );
        const settled =
          current !== null &&
          Math.abs(current.x - previous.x) < 0.5 &&
          Math.abs(current.y - previous.y) < 0.5;
        if (current) {
          previous = current;
        }
        return settled;
      },
      { intervals: [150] },
    )
    .toBe(true);
  return previous;
}

export async function clickAtom(page: Page, atomId: number) {
  const { x, y } = await atomPosition(page, atomId);
  await page.mouse.click(x, y);
}

/**
 * Clicks the bond between two atoms. A double or triple bond's middle can
 * fall between its strands, so nearby points are tried until its menu opens.
 */
export async function clickBond(page: Page, a: number, b: number) {
  const from = await atomPosition(page, a);
  const to = await atomPosition(page, b);
  const x = (from.x + to.x) / 2;
  const y = (from.y + to.y) / 2;
  // Perpendicular to the bond on screen
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const nx = -(to.y - from.y) / length;
  const ny = (to.x - from.x) / length;
  const menu = page.getByTestId("bond-menu");
  for (const offset of [0, 4, -4, 8, -8]) {
    await page.mouse.click(x + nx * offset, y + ny * offset);
    if (await menu.isVisible()) {
      return;
    }
    await page.waitForTimeout(100);
    if (await menu.isVisible()) {
      return;
    }
  }
}

/** Opens a starter section's accordion (all start closed) */
export async function openSection(scope: Locator, group = "everyday") {
  await scope
    .locator(`[data-library-group="${group}"]`)
    .locator("button[aria-expanded]")
    .click();
}
