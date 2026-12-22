import { test, expect } from "@playwright/test";

for (const width of [390,1440]) {
  test(`scroll distance scrubs the same frame, pauses while still, and never conceals finished content at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:800});await page.emulateMedia({reducedMotion:"no-preference"});await page.goto("/");
    const node=page.locator("#history");const id=await node.getAttribute("data-draft-id");expect(id).not.toBeNull();
    const where=await node.evaluate(e=>e.getBoundingClientRect().top+scrollY);
    const at=async(y:number)=>{await page.evaluate(y=>scrollTo({top:y,behavior:"instant"}),y);await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));};
    await at(where-740);
    const phase=()=>node.evaluate(el=>Number((el as HTMLElement).dataset.draftP));
    await expect.poll(phase).toBeGreaterThan(50); const p1=await phase(); expect(p1).toBeLessThan(380);
    const frame=page.locator(`.draft-box[data-for="${id}"]`);
    await expect(frame.locator(".draft-size")).toBeVisible(); const first=await frame.locator(".draft-size").textContent();
    await page.waitForTimeout(240);expect(await phase()).toBe(p1);
    await at(where-677);const p2=await phase();expect(p2).toBeGreaterThan(p1+80);
    expect(await frame.locator(".draft-size").textContent()).not.toBe(first);
    await at(where-230); await expect(node).not.toHaveAttribute("data-draft-phase",/./);
    await at(0);await at(where-680);await expect(frame).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.locator('.site-header a[href="#history"]').evaluate(el=>(el as HTMLAnchorElement).click());
    await expect.poll(()=>node.evaluate(el=>Math.abs(el.getBoundingClientRect().top))).toBeLessThan(30);
  });
}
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
