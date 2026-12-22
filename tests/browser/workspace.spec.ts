import { expect, test } from "@playwright/test";

for (const direction of ["long", "short"] as const) {
  test(`example prices preserve inputs and only save after submit: ${direction}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "工作区导航" });
    await expect(nav.getByRole("link", { name: "历史" })).toBeVisible();
    await page.locator(".direction").getByRole("button", {
      name: direction === "long" ? "做多" : "做空",
    }).click();
    await page.getByLabel("账户总额").fill("2000");
    await page.getByRole("button", { name: "填入示例价格" }).click();
    await expect(page.getByLabel("账户总额")).toHaveValue("2000");
    await expect(page.getByLabel("开仓价格")).toHaveValue("100");
    await expect(page.getByLabel("止损价格")).toHaveValue(direction === "long" ? "95" : "105");
    await expect(page.locator("#history tbody tr")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "填入示例价格" })).toHaveCount(0);
    await page.getByRole("button", { name: "计算仓位" }).click();
    await expect(page.getByTestId("position-value")).toContainText(direction === "long" ? "786.20" : "785.51");
    await expect(page.locator("#history tbody tr")).toHaveCount(1);
    await nav.getByRole("link", { name: "结果" }).click();
    await expect(page).toHaveURL(/#plan$/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

test("risk checks stay visible and details can be opened by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "填入示例价格" }).click();
  await page.getByRole("button", { name: "计算仓位" }).click();
  const plan = page.getByRole("region", { name: "计算结果" });
  const summary = plan.locator(".metric-disclosure summary");
  const overview = plan.locator('dl[aria-label="关键指标"]');
  const details = plan.locator('dl[aria-label="详细指标"]');
  await expect(overview.locator("dt")).toHaveCount(4);
  await expect(plan.locator(".risk-checks .risk-item")).toHaveCount(7);
  await expect(plan.getByRole("heading", { name: "逐条风险检查" })).toBeVisible();
  await expect(details).toBeHidden();
  await summary.focus();
  await summary.press("Enter");
  await expect(details.locator("dt")).toHaveCount(8);
  await expect(details.getByText("双边手续费", { exact: true })).toBeVisible();
  await summary.press("Enter");
  await expect(details).toBeHidden();
  await page.getByLabel("账户总额").fill("2000");
  await expect(plan.getByText("待重新计算", { exact: true })).toBeVisible();
  await expect(plan.locator(".panel-heading .status")).toHaveCount(0);
});

test("committed results replay without moving focus or closing open details", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("button", { name: "填入示例价格" }).click();
  const submit = page.getByRole("button", { name: "计算仓位" });
  await submit.click();
  const plan = page.locator("#plan");
  const amount = plan.getByTestId("position-value");
  const overview = plan.locator(".result-steps > .metric");
  const summary = plan.locator(".metric-disclosure summary");
  await expect(overview).toHaveCount(4);
  await expect(amount).toHaveCSS("animation-name", "workspace-step-in");
  await expect(plan.locator(".result-line")).toHaveCSS("animation-name", "workspace-rule-in");
  await expect(overview.nth(3)).toHaveCSS("animation-delay", "0.115s");
  await expect(plan.locator(".risk-heading")).toHaveCSS("animation-name", "none");
  await expect(plan.locator(".liquidation")).toHaveCSS("animation-name", "none");
  expect(await plan.getAttribute("data-reveal")).toBeNull();
  const first = await amount.elementHandle();
  await summary.focus();
  await summary.press("Enter");
  await expect(summary).toBeFocused();
  await expect(plan.locator(".metric-disclosure")).toHaveJSProperty("open", true);
  await page.getByLabel("账户总额").fill("2000");
  await expect(plan.getByText("待重新计算", { exact: true })).toBeVisible();
  expect(await first!.evaluate(el => el.isConnected)).toBe(true);
  await submit.click();
  await expect(amount).toContainText("785.51");
  expect(await first!.evaluate(el => el.isConnected)).toBe(false);
  await expect(plan.locator(".metric-disclosure")).toHaveJSProperty("open", true);
  await expect(submit).toBeFocused();
});

test("reduced motion skips every new entrance even after a live preference change", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("button", { name: "填入示例价格" }).click();
  await page.getByRole("button", { name: "计算仓位" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const plan = page.locator("#plan");
  await plan.locator(".metric-disclosure summary").click();
  for (const item of [page.locator(".hero h1"), page.locator(".hero p"),
    plan.getByTestId("position-value"), plan.locator(".result-line"),
    plan.locator(".result-steps > .metric").last(),
    plan.locator(".metric-disclosure > .metrics-grid")]) {
    await expect(item).toHaveCSS("animation-name", "none");
    await expect(item).toHaveCSS("transform", "none");
    await expect(item).toHaveCSS("opacity", "1");
  }
  await expect(plan.getByTestId("position-value")).toContainText("569.49");
});

test("empty actions explain availability; filtering cannot silently delete hidden selections",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("button",{name:/导出 Excel/})).toBeDisabled();
  await expect(page.getByRole("button",{name:"选择删除"})).toBeDisabled();
  await expect(page.getByRole("button",{name:"恢复自动 3:1"})).toBeDisabled();
  await page.getByRole("button",{name:"填入示例价格"}).click();
  await page.getByRole("button",{name:"计算仓位"}).click();
  await page.getByRole("button",{name:"选择删除"}).click();
  await page.locator("#history tbody input[type=checkbox]").first().check();
  await expect(page.getByRole("button",{name:"删除选中 (1)"})).toBeEnabled();
  await page.locator(".history-filter").getByRole("button",{name:"做多"}).click();
  await expect(page.getByRole("button",{name:"删除选中 (0)"})).toBeDisabled();
  await page.locator(".history-filter").getByRole("button",{name:"全部"}).click();
  await expect(page.locator("#history tbody tr")).toHaveCount(1);
  await page.getByText("计算口径与限制",{exact:true}).click();
  await expect(page.locator(".model-note p").first()).toContainText("按 U 本位线性合约");
});
