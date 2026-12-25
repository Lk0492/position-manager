import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`first-load measured frames precede glyphs and settle at double speed at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: width === 390 ? "dark" : "light" });
    await page.addInitScript(() => {
      const samples: { time: number; p: number; width: number; pins: number; label: boolean; phase: string; hidden: number; actual: number }[] = [];
      const state = { samples, done: false };
      (window as Window & { draftSamples?: typeof state }).draftSamples = state;
      const start = performance.now();
      let seen = false;
      const sample = (now: number) => {
        const t = document.querySelector<HTMLElement>(".hero h1[data-draft-id]");
        const frame = t && document.querySelector<HTMLElement>(`.draft-box[data-for="${t.dataset.draftId}"]`);
        if (t) {
          seen = true;
          const range = document.createRange(); range.selectNodeContents(t);
          const hidden = [...CSS.highlights?.get("pm-unwritten") || []].filter(r => t.contains(r.startContainer)).reduce((n,r) => n + r.toString().length, 0);
          samples.push({
            time: now, p: Number(t.dataset.draftP ?? 0), width: frame?.getBoundingClientRect().width ?? 0,
            pins: frame?.querySelectorAll(".draft-pin").length ?? 0, label: /\d+ × \d+/.test(frame?.querySelector(".draft-size")?.textContent ?? ""),
            phase: t.dataset.draftPhase ?? "", hidden, actual: range.getBoundingClientRect().width,
          });
        }
        if (seen && !t) { state.done = true; return; }
        if (performance.now() - start < 6000) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.goto("/");
    const result = await page.waitForFunction(() => {
      const state = (window as Window & { draftSamples?: { samples: unknown[]; done: boolean } }).draftSamples;
      return state?.done ? state.samples : false;
    }).then(j => j.jsonValue()) as { time: number; p: number; width: number; pins: number; label: boolean; phase: string; hidden: number; actual: number }[];
    const early = result.find(s => s.p > 20 && s.p < 220 && s.label);
    const full = result.find(s => s.p >= 450 && s.p < 950 && s.label);
    const late = result.find(s => s.p >= 850 && s.p < 990);
    expect(early).toBeTruthy();
    expect(full).toBeTruthy();
    expect(late).toBeTruthy();
    expect(early!.pins).toBe(4);
    expect(early!.phase).toBe("wire");
    expect(full!.phase).toBe("develop");
    expect(full!.width).toBeGreaterThan(early!.width + 2);
    expect(Math.abs(full!.width - full!.actual)).toBeLessThan(2);
    expect(late!.hidden).toBe(0);
    const estimatedDuration = (late!.time - early!.time) * 1000 / (late!.p - early!.p);
    expect(estimatedDuration).toBeGreaterThan(500);
    expect(estimatedDuration).toBeLessThan(800);
    await expect(page.locator(".hero h1")).not.toHaveAttribute("data-draft-id", /./);
    await expect(page.locator(".draft-layer")).toHaveCSS("pointer-events", "none");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("stop, reduced motion, forced colors and deep links leave ordinary native text", async ({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"}); await page.goto("/");
  await page.getByRole("button",{name:/跳过绘制/}).click();
  await expect(page.locator(".app")).not.toHaveAttribute("data-draft","on");
  await expect(page.locator(".draft-box")).toHaveCount(0);
  await page.reload(); await expect(page.locator(".draft-box").first()).toBeVisible();
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator(".draft-layer")).toBeHidden();
  expect(await page.evaluate(()=>CSS.highlights?.has("pm-unwritten"))).toBeFalsy();
  await page.emulateMedia({reducedMotion:"no-preference",forcedColors:"active"}); await page.reload();
  await expect(page.locator(".draft-box")).toHaveCount(0);
  await page.emulateMedia({forcedColors:"none"}); await page.goto("/?test=section#parameters");
  await expect(page.locator(".draft-layer")).toBeHidden(); await expect(page.getByLabel("交易所")).toBeEnabled();
});

test("focus reveals form immediately; actual risk, amount and saved data never wait for drawing",async({page})=>{
  await page.goto("/"); await page.getByLabel("账户总额").focus();
  await expect(page.locator("#parameters [data-draft-phase]")).toHaveCount(0);
  await page.getByRole("button",{name:"填入示例价格"}).click();
  await page.getByRole("button",{name:"计算仓位"}).click();
  await expect(page.getByTestId("position-value")).toContainText("569.49");
  await expect(page.locator(".risk-item")).toHaveCount(7);
  expect(await page.locator(".risk-checks").evaluate(el=>[...CSS.highlights?.get("pm-unwritten")||[]].some(r=>el.contains(r.startContainer)))).toBe(false);
  await page.keyboard.press("Escape"); await expect(page.locator(".draft-layer")).toBeHidden();
});
