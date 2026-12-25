import { expect, test, type Page } from "@playwright/test";

const endState = (page: Page) => page.evaluate(() => {
  const viewport = document.scrollingElement!;
  const inView = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.top < viewport.clientHeight && r.bottom > 0;
  };
  const hidden = [...(CSS.highlights?.get("pm-unwritten") ?? [])];
  return {
    remaining: Math.max(0, viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop),
    boxes: document.querySelectorAll(".draft-box").length,
    badges: document.querySelectorAll(".draft-size").length,
    guides: document.querySelectorAll(".draft-guide:not([hidden])").length,
    pending: [...document.querySelectorAll("[data-draft-id]")].filter(inView).length,
    concealed: hidden.filter(r => r.toString().length && r.startContainer.parentElement && inView(r.startContainer.parentElement)).length,
    footerPending: document.querySelectorAll("footer[data-draft-id],footer [data-draft-id]").length,
  };
});

async function expectSettled(page: Page) {
  await expect.poll(async () => (await endState(page)).remaining).toBeLessThanOrEqual(1);
  await expect.poll(async () => {
    const { remaining: _, ...ink } = await endState(page);
    return ink;
  }).toEqual({ boxes: 0, badges: 0, guides: 0, pending: 0, concealed: 0, footerPending: 0 });
  await expect(page.locator("[data-draft-skip]")).toBeHidden();
}

const scrollToY = (page: Page, y: number) => page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), y);
async function runway(page: Page) {
  return page.locator("footer").evaluate(el => {
    const root = document.scrollingElement!;
    return {
      enter: el.getBoundingClientRect().top + scrollY - root.clientHeight,
      end: root.scrollHeight - root.clientHeight,
    };
  });
}

for (const size of [{ width: 1536, height: 864, mobile: false }, { width: 390, height: 760, mobile: true }]) {
  test.describe(size.mobile ? "touch viewport" : "desktop viewport", () => {
    test.use({ viewport: { width: size.width, height: size.height }, isMobile: size.mobile, hasTouch: size.mobile });
    test("the last frames finish at rest and stay readable at End and on return", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto("/");
      const { enter, end } = await runway(page);
      const middle = (Math.max(0, enter) + end) / 2;
      const footer = page.locator("footer");
      const id = await footer.getAttribute("data-draft-id");
      expect(id).not.toBeNull();
      await scrollToY(page, middle);
      const progress = () => footer.evaluate(el => Number(el.dataset.draftP ?? 1000));
      await expect.poll(progress).toBeGreaterThan(35);
      const paused = await page.evaluate(() => scrollY);
      // Allow the real frame clock to finish; do not move the page to trigger it.
      await expect(footer).not.toHaveAttribute("data-draft-id", /./, { timeout: 1400 });
      expect(await page.evaluate(() => scrollY)).toBe(paused);
      expect(await progress()).toBe(1000);
      await expect(page.locator(`.draft-box[data-for="${id}"]`)).toHaveCount(0);
      await expect(page.locator(".draft-guide:not([hidden])")).toHaveCount(0);
      if (size.mobile) await scrollToY(page, end);
      else await page.keyboard.press("End");
      await expectSettled(page);
      await page.waitForTimeout(280);
      await expectSettled(page);
      await scrollToY(page, middle);
      await expect(page.locator("footer[data-draft-id],footer [data-draft-id]")).toHaveCount(0);
      await expect(page.locator(`.draft-box[data-for="${id}"]`)).toHaveCount(0);
      await scrollToY(page, end);
      await expectSettled(page);
    });
  });
}

test("growing the viewport onto the bottom releases the guides without another scroll event", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.goto("/");
  const { end } = await runway(page);
  await scrollToY(page, end - 55);
  await expect(page.locator(".draft-box").first()).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 920 });
  await expectSettled(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expectSettled(page);
});

test("a page fitting in the viewport never needs a fictional extra scroll; reduced motion stays immediate", async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 4000 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  expect((await runway(page)).end).toBe(0);
  await expectSettled(page);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await scrollToY(page, (await runway(page)).end);
  await expectSettled(page);
  await expect(page.locator(".draft-layer")).toBeHidden();
});

test("jumping straight to End settles the footer, not every unseen section in the document", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const unseen = page.locator("#history");
  const spot = await unseen.evaluate(el => {
    const r = el.getBoundingClientRect(), vh = document.scrollingElement!.clientHeight;
    return { id: el.dataset.draftId, top: r.top + scrollY, bottom: r.bottom + scrollY, vh };
  });
  const { end } = await runway(page);
  expect(spot.id).toBeTruthy();
  expect(spot.top).toBeGreaterThan(spot.vh + 90);
  expect(spot.bottom).toBeLessThan(end - 90);
  await scrollToY(page, end);
  await expectSettled(page);
  await expect(unseen).toHaveAttribute("data-draft-id", spot.id!);
  await scrollToY(page, spot.top - spot.vh + 85);
  // Its first real visit starts the clock, and it settles without another scroll.
  const progress = () => unseen.evaluate(el => Number(el.dataset.draftP ?? 1000));
  await expect.poll(progress).toBeGreaterThan(30);
  await expect(unseen).not.toHaveAttribute("data-draft-id", /./, { timeout: 1400 });
});

test("the CSS clipping fallback also releases footer text and dimensions", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, "Highlight", { value: undefined, configurable: true }); });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".app")).toHaveAttribute("data-draft-fallback", "");
  await scrollToY(page, (await runway(page)).end);
  await expectSettled(page);
  await expect(page.locator("footer > div > span").first()).toHaveCSS("clip-path", "none");
});
