import { expect, test } from "@playwright/test";
import { clickAtom, open } from "./helpers";

const ETHANOL = {
  cid: 702,
  title: "Ethanol",
  iupacName: "ethanol",
  description:
    "Ethanol is a primary alcohol that is ethane in which one of the hydrogens is substituted by a hydroxy group.",
};

test("shows PubChem details for a known compound", async ({ page }) => {
  await open(page, "/", { CCO: ETHANOL });
  const lookup = page.getByTestId("lookup");
  const atomMenu = page.getByTestId("atom-menu");

  // Methane isn't in the fake PubChem
  await expect(lookup).toContainText("Not in PubChem");

  // C1 → C2 → O4 makes ethanol
  await clickAtom(page, 1);
  await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
  await atomMenu.getByRole("button", { name: "Carbon" }).click();
  await clickAtom(page, 2);
  await atomMenu.getByRole("button", { name: "Add atom or ring" }).click();
  await atomMenu.getByRole("button", { name: "Oxygen" }).click();

  await expect(lookup).toContainText("Known compound");
  await expect(page.getByTestId("compound-title")).toHaveText("Ethanol");
  await expect(page.getByTestId("compound-description")).toContainText(
    "primary alcohol",
  );
  await expect(
    lookup.getByRole("link", { name: /View on PubChem/ }),
  ).toHaveAttribute("href", "https://pubchem.ncbi.nlm.nih.gov/compound/702");

  // The panel grows (animated) to fit the details, without clipping them
  const panel = page.getByTestId("info-panel");
  await expect
    .poll(() => panel.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeLessThanOrEqual(1);
});

test("uses PubChem's name when the local namer can't name it", async ({
  page,
}) => {
  // Methyl acetate is an ester, outside the local namer's scope
  await open(page, "/?demo=methylAcetate", {
    "CC(OC)=O": {
      cid: 6584,
      title: "Methyl acetate",
      iupacName: "methyl acetate",
    },
  });

  await expect(page.getByTestId("molecule-name")).toHaveText("methyl acetate");
  await expect(page.getByTestId("info-panel")).toContainText(
    "IUPAC name from PubChem",
  );
});

test("offers a retry when PubChem can't be reached", async ({ page }) => {
  let fail = true;
  await page.route("https://pubchem.ncbi.nlm.nih.gov/**", async (route) => {
    if (fail) {
      await route.fulfill({ status: 503, json: {} });
    } else {
      await route.fulfill({ json: { IdentifierList: { CID: [0] } } });
    }
  });
  await page.goto("/");
  await page
    .getByTestId("start-screen")
    .getByRole("button", { name: "Carbon", exact: true })
    .click();

  const lookup = page.getByTestId("lookup");
  await expect(lookup).toContainText("Couldn't reach PubChem");

  fail = false;
  await lookup.getByRole("button", { name: "Retry" }).click();
  await expect(lookup).toContainText("Not in PubChem");
});
