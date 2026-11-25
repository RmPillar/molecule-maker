import { expect, type Page } from "@playwright/test";
import type Experience from "../src/render/Experience";

declare global {
  interface Window {
    experience?: Experience;
  }
}

export async function open(page: Page, path = "/") {
  await page.goto(path);
  await page.waitForFunction(() => window.experience !== undefined);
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

export async function clickBond(page: Page, a: number, b: number) {
  const from = await atomPosition(page, a);
  const to = await atomPosition(page, b);
  await page.mouse.click((from.x + to.x) / 2, (from.y + to.y) / 2);
}
