import { test, expect } from "@playwright/test";

for (const width of [390,1280]) {
  test(`measured selection frames precede glyphs and expand to the actual title at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:820});
    await page.emulateMedia({reducedMotion:"no-preference",colorScheme:width===390?"dark":"light"});
    // Record from the first animation frame rather than relying on locator polling to catch a 100ms window.
    await page.addInitScript(() => {
      const samples: {p:number;width:number}[] = [];
      (window as Window & {draftSamples?: typeof samples}).draftSamples=samples;
      const start=performance.now();
      const sample=()=>{const t=document.querySelector<HTMLElement>(".hero h1[data-draft-id]");
        const frame=t&&document.querySelector<HTMLElement>(`.draft-box[data-for="${t.dataset.draftId}"]`);
        if(t&&frame) samples.push({p:Number(t.dataset.draftP),width:frame.getBoundingClientRect().width});
        if(performance.now()-start<9000) requestAnimationFrame(sample);
      }; requestAnimationFrame(sample);
    });
    await page.goto("/");
    const title=page.locator(".hero h1");
    const id=await title.getAttribute("data-draft-id"); expect(id).not.toBeNull();
    const box=page.locator(`.draft-box[data-for="${id}"]`);
    await expect(box).toBeVisible();
    await expect(box.locator(".draft-pin")).toHaveCount(4);
    await expect(box.locator(".draft-size")).toHaveText(/\d+ × \d+/);
    const early=await page.waitForFunction(()=>{
      const samples=(window as Window & {draftSamples?: {p:number;width:number}[]}).draftSamples || [];
      return samples.find(s=>s.p>12 && s.p<200)?.width || false;
    }).then(j=>j.jsonValue()) as number;
    await expect(title).toHaveAttribute("data-draft-phase","develop");
    const full=await box.evaluate(n=>n.getBoundingClientRect().width);
    expect(full).toBeGreaterThan(early+2);
    const actual=await title.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect().width;});
    expect(Math.abs(full-actual)).toBeLessThan(2);
    // Where available, the unfinished suffix is a native text Range, not duplicate hidden labels.
    await expect.poll(()=>title.evaluate(el=>{const h=CSS.highlights?.get("pm-unwritten");return h?[...h].filter(r=>el.contains(r.startContainer)).reduce((n,r)=>n+r.toString().length,0):0;})).toBe(0);
    await expect(box).toHaveCount(0);
    await expect(page.locator(".draft-layer")).toHaveCSS("pointer-events","none");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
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
