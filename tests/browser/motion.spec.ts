import { test, expect } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`visible drawing continues at rest, settles and never replays on return at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const node = page.locator("#history");
    const id = await node.getAttribute("data-draft-id");
    expect(id).not.toBeNull();
    const result = await page.evaluate(async () => {
      const el = document.querySelector<HTMLElement>("#history")!;
      const title = el.querySelector("h2")!;
      const vh = document.scrollingElement!.clientHeight;
      const where = el.getBoundingClientRect().top + scrollY;
      scrollTo({ top: where - vh + 180, behavior: "instant" });
      const y = scrollY;
      const samples: { t: number; p: number; width: number; pinCount: number; label: boolean; y: number }[] = [];
      const started = performance.now();
      await new Promise<void>(resolve => {
        const sample = (now: number) => {
          const box = document.querySelector<HTMLElement>(`.draft-box[data-for="${el.dataset.draftId}"]`);
          samples.push({
            t: now - started, p: Number(el.dataset.draftP ?? 1000), width: box?.getBoundingClientRect().width ?? 0,
            pinCount: box?.querySelectorAll(".draft-pin").length ?? 0,
            label: /\d+ × \d+/.test(box?.querySelector(".draft-size")?.textContent ?? ""), y: scrollY,
          });
          if (now - started > 1250) resolve(); else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      const hidden = [...CSS.highlights?.get("pm-unwritten") || []].some(r => title.contains(r.startContainer) && r.toString().length);
      return { where, y, samples, hidden, active: el.hasAttribute("data-draft-id") };
    });
    const rising = result.samples.filter(s => s.p > 12 && s.p < 980);
    expect(rising.length).toBeGreaterThan(2);
    expect(rising.every(s => Math.abs(s.y - result.y) <= 1)).toBe(true);
    expect(rising.some(s => s.pinCount === 4 && s.label)).toBe(true);
    expect(rising.at(-1)!.p).toBeGreaterThan(rising[0].p + 100);
    expect(Math.max(...rising.map(s => s.width))).toBeGreaterThan(rising[0].width + 2);
    expect(result.active).toBe(false);
    expect(result.hidden).toBe(false);
    await expect(page.locator(`.draft-box[data-for="${id}"]`)).toHaveCount(0);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), result.y);
    await expect(node).not.toHaveAttribute("data-draft-id", /./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.site-header a[href="#history"]').evaluate(el => (el as HTMLAnchorElement).click());
    await expect.poll(() => node.evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(30);
  });
}

test("rapidly scrolling away finishes a started section, without globally skipping unseen content", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const state = await page.evaluate(async () => {
    const history = document.querySelector<HTMLElement>("#history")!;
    const footer = document.querySelector<HTMLElement>("footer")!;
    const vh = document.scrollingElement!.clientHeight;
    const y = history.getBoundingClientRect().top + scrollY - vh + 120;
    const footerID = footer.dataset.draftId;
    scrollTo({ top: y, behavior: "instant" });
    await new Promise<void>(resolve => {
      const end = performance.now() + 500;
      const sample = () => {
        const p = Number(history.dataset.draftP);
        if ((p > 30 && p < 900) || performance.now() > end) resolve();
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const painted = Number(history.dataset.draftP);
    scrollTo({ top: 0, behavior: "instant" });
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return { y, painted, historyDone: !history.hasAttribute("data-draft-id"), footerID, footerStillUnseen: footer.dataset.draftId === footerID };
  });
  expect(state.painted).toBeGreaterThan(30);
  expect(state.painted).toBeLessThan(900);
  expect(state.historyDone).toBe(true);
  expect(state.footerID).toBeTruthy();
  expect(state.footerStillUnseen).toBe(true);
  await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), state.y);
  await expect(page.locator("#history")).not.toHaveAttribute("data-draft-id", /./);
});

test("reduced motion and a live preference change leave all content usable", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  const last = page.locator(".loss-reminder");
  await last.evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  await expect(last).toHaveCSS("opacity", "1");
  expect(await last.evaluate((el) => el.getAnimations().length)).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("[data-revealing]")).toHaveCount(0);
  await expect(last).toHaveCSS("transform", "none");
});

test("keyboard focus and missing observer support never hide controls", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const exportButton = page.locator(".history-filter").getByRole("button", { name: "全部" });
  await exportButton.focus();
  await expect(exportButton).toBeFocused();
  await expect(page.locator("#history")).toHaveCSS("opacity", "1");
  await expect(page.locator("#history")).toHaveCSS("transform", "none");
  await page.addInitScript(() => {
    delete (window as unknown as Record<string, unknown>).IntersectionObserver;
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "计算仓位" })).toBeVisible();
  await expect(page.locator(".loss-reminder")).toHaveCSS("opacity", "1");
});

test("returning to the page checks updates and throttles repeated focus events", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.clock.setFixedTime(Date.now() + 120_000);
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const original = registration!.update.bind(registration);
    (window as unknown as Record<string, unknown>).updateCalls = 0;
    registration!.update = async () => {
      (window as unknown as Record<string, number>).updateCalls += 1;
      return original();
    };
    window.dispatchEvent(new Event("focus"));
  });
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as Record<string, number>).updateCalls,
      ),
    )
    .toBe(1);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("online"));
  });
  expect(
    await page.evaluate(
      () => (window as unknown as Record<string, number>).updateCalls,
    ),
  ).toBe(1);
});
