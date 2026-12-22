import { expect, test } from "@playwright/test";

type Mark = { region: string; stamp: number };
type InkObservation = { starts: Mark[]; partial: boolean; readyAtStart: boolean };
declare global { interface Window { __inkCheck?: InkObservation } }

for (const width of [390, 1280]) {
  test(`first paint traces in sequence without covering the controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: width === 390 ? "dark" : "light" });
    // Observe the shipped timeline; do not inject an animation or slow the app down.
    await page.addInitScript(() => {
      const observation: InkObservation = { starts: [], partial: false, readyAtStart: false };
      window.__inkCheck = observation;
      document.addEventListener("animationstart", (event) => {
        if (event.animationName !== "ink-outline" || !(event.target instanceof SVGElement)) return;
        const line = event.target;
        const region = line.closest("header") ? "header" : line.closest(".hero") ? "title"
          : line.closest("#parameters") ? "form" : "plan";
        observation.starts.push({ region, stamp: performance.now() });
        if (region !== "form") return;
        const control = document.querySelector<HTMLSelectElement>("#exchange")!;
        const box = control.getBoundingClientRect();
        observation.readyAtStart = !control.disabled && getComputedStyle(control).opacity === "1"
          && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === control;
        function sample() {
          const length = parseFloat(getComputedStyle(line).strokeDashoffset);
          if (length > .04 && length < .96) observation.partial = true;
          else if (line.closest("[data-opening]") && !observation.partial) requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
    });
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => window.__inkCheck?.starts.length)).toBe(4);
    await expect.poll(() => page.evaluate(() => window.__inkCheck?.partial)).toBe(true);
    const observation = await page.evaluate(() => window.__inkCheck!);
    expect(observation.starts.map(mark => mark.region)).toEqual(["header", "title", "form", "plan"]);
    expect(observation.starts[3].stamp - observation.starts[0].stamp).toBeGreaterThan(150);
    expect(observation.readyAtStart).toBe(true);
    await expect(page.locator(".app")).not.toHaveAttribute("data-opening", "ink");
    await expect(page.locator(".ink-frame").first()).toBeHidden();
    await expect(page.locator(".title-fill")).toHaveCSS("clip-path", "none");
    await page.getByRole("button", { name: "填入示例价格" }).click();
    await page.getByRole("button", { name: "计算仓位" }).click();
    await expect(page.locator(".risk-checks .risk-item")).toHaveCount(7);
    expect(await page.evaluate(() => window.__inkCheck!.starts.length)).toBe(4);
  });
}

test("reduced motion, live changes and direct section links skip the opening", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const ink = page.locator(".ink-frame").first();
  await expect(ink).toBeHidden();
  await expect(page.locator(".title-fill")).toHaveCSS("clip-path", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(ink).toBeHidden();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(ink).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(ink).toBeHidden();
  await expect(page.locator(".app")).not.toHaveAttribute("data-opening", "ink");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?deep=1#parameters");
  await expect(ink).toBeHidden();
  await expect(page.getByLabel("交易所")).toBeEnabled();
});

test("forced colors use the static page", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".ink-rail").first()).toBeHidden();
  await expect(page.locator(".title-fill")).toHaveCSS("clip-path", "none");
});
