import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  autoTakeProfit,
  calculate,
  defaults,
  presets,
  riskChecks,
  type FormValues,
} from "../src/lib/calculator";
import { validHistory } from "../src/lib/storage";
const legacy = readFileSync(new URL("./legacy.html", import.meta.url), "utf8");
function extract(name: string) {
  const start = legacy.indexOf(`function ${name}(`);
  return legacy.slice(start, legacy.indexOf("\n}", start) + 2);
}
function legacyCalculate(form: FormValues) {
  const elements: Record<string, { value: string }> = Object.fromEntries(
    Object.entries(form).map(([k, value]) => [k, { value }]),
  );
  elements.symbolInput = { value: form.symbol };
  const start = legacy.indexOf("function calculate()");
  const end = legacy.indexOf(
    "  document.getElementById('resultCard').style.display = 'block';",
    start,
  );
  const recordStart = legacy.indexOf("    const record = {", end);
  const recordEnd = legacy.indexOf("\n    };", recordStart) + 7;
  const source = `${extract("getFeeRates")}\n${extract("getQuantityDecimals")}\n${extract("fmt")}\nfunction validate(){ return {ok:true}; }\nfunction hideValidation(){}\nfunction genId(){return 1;}\nfunction fmtTime(){return 'legacy';}\n${legacy.slice(start, end)}\n${legacy.slice(recordStart, recordEnd)}\nreturn record;\n}\ncalculate();`;
  return vm.runInNewContext(source, {
    document: {
      getElementById: (id: string) => elements[id],
      querySelector: () => ({ value: form.direction }),
    },
  });
}
const base: FormValues = {
  ...defaults,
  entryPrice: "100000",
  stopLoss: "105000",
  takeProfit: "84000",
  symbol: "BTC",
};
describe("per-fill cashflow and compatibility", () => {
  for (const direction of ["long","short"] as const) for (const feePreset of Object.keys(presets)) {
    it(`${direction} / ${feePreset}: reconcile independent cashflows at both exits`, () => {
      const sign = direction === "long" ? 1 : -1;
      const form = { ...base, direction, feePreset, stopLoss: sign === 1 ? "95000" : "105000", takeProfit: sign === 1 ? "116000" : "84000" };
      const r = calculate(form), f = presets[feePreset].taker / 100;
      const net = (exit: number) => r.quantity * (sign * (exit - r.entryPrice) - f * r.entryPrice - f * exit);
      expect(-net(r.stopLoss)).toBeCloseTo(r.maxLossAmount, 9);
      expect(net(r.takeProfit)).toBeCloseTo(r.expectedProfit, 9);
      expect(net(r.breakEvenPrice)).toBeCloseTo(0, 8);
      expect(r.closeFeeAtStop).toBeCloseTo(r.quantity * r.stopLoss * f, 10);
      expect(r.closeFee).toBeCloseTo(r.quantity * r.takeProfit * f, 10);
      expect(r.feeModel).toBe("per-fill-v1");
      // Unchanged inputs and history keys remain compatible; old numbers stay snapshots.
      const old = legacyCalculate(form);
      expect(validHistory([old, r])).toBe(true);
      expect(r.maxLossAmount).toEqual(old.maxLossAmount);
      expect(r.symbol).toEqual(old.symbol);
    });
  }
  it("custom rates work with fractional prices and do not charge maker on a taker fill", () => {
    const form = {...base, entryPrice:"0.123456",stopLoss:"0.13",takeProfit:"0.10",feePreset:"custom_fee", customFeeTaker:"0.032",customFeeMaker:"0.01"};
    const r = calculate(form);
    expect(r.openFee).toBeCloseTo(r.quantity * .123456 * .00032, 9);
    expect(calculate({...form,customFeeMaker:"0.9"}).positionValue).toBe(r.positionValue);
  });
});
describe("edge cases and risk limits", () => {
  it("auto target solves the after-fee 3:1 equation to the displayed precision", () => {
    const r = calculate({...base,takeProfit:""});
    expect(r.takeProfit).toBe(84640.16);
    expect(r.riskRewardRatio).toBeCloseTo(3,5);
  });
  it("automatic targets add no double charge; zero-cost break-even equals entry", () => {
    for (const direction of ["long","short"] as const) {
      const r = calculate({...base,direction,stopLoss:direction==="long"?"95000":"105000",takeProfit:""});
      expect(autoTakeProfit({...base,direction,stopLoss:String(r.stopLoss)})).toBe(String(r.takeProfit));
      expect(Math.abs(r.expectedProfit-3*r.maxLossAmount)).toBeLessThan(.001);
    }
  });
  it("zero custom fees stay zero", () => {
    const result = calculate({
      ...base,
      feePreset: "custom_fee",
      customFeeMaker: "0",
      customFeeTaker: "0",
      takeProfit: "",
    });
    expect(result.totalFee).toBe(0);
    expect(result.takeProfit).toBe(85000);
    expect(result.riskRewardRatio).toBeCloseTo(3);
  });
  it("sub-cent target remains positive and keeps meaningful precision", () => {
    const result = calculate({
      ...base,
      direction: "long",
      entryPrice: "0.000012",
      stopLoss: "0.000011",
      takeProfit: "",
    });
    expect(result.takeProfit).toBeGreaterThanOrEqual(0.00001504321944875194);
    expect(result.takeProfit).toBeLessThan(0.00001504321944875194 + 1e-13);
    expect(result.riskRewardRatio).toBeCloseTo(3, 6);
  });
  it.each([
    { entryPrice: "Infinity" },
    { accountTotal: "-1" },
    { stopLoss: "99000" },
    { takeProfit: "105000" },
    { maxLossPercent: "100" },
    { customFeeTaker: "-1", feePreset: "custom_fee" },
    { takeProfit: "NaN" },
    { direction: "sideways" as FormValues["direction"] },
    { feePreset:"custom_fee", customFeeTaker:"100" },
  ])("rejects invalid input %o", (patch) => {
    expect(() => calculate({ ...base, ...patch })).toThrow();
  });
  it("flags insufficient funds, fee impact, high leverage, and bad reward", () => {
    const r = calculate({
      ...base,
      stopLoss: "100010",
      takeProfit: "99999",
      leverage: "50",
      maxLossPercent: "5",
    });
    const checks = riskChecks(r);
    expect(checks).toHaveLength(7);
    expect(checks.find((c) => c.title === "盈亏比")?.level).toBe("danger");
    expect(checks.find((c) => c.title === "手续费影响")?.level).toBe("danger");
    expect(checks.find((c) => c.title === "杠杆倍数")?.level).toBe("warn");
    expect(
      riskChecks(calculate({ ...base, stopLoss: "100010", leverage: "1" }))[0]
        .level,
    ).toBe("danger");
  });
  it.each(["long","short"] as const)("isolated scenario balances the ledger at the estimated mark: %s", (direction) => {
    const r=calculate({...base,direction,leverage:"10",stopLoss:direction==="long"?"95000":"105000",takeProfit:""});
    const equity=r.marginRequired + r.quantity * (direction==="long"?1:-1) * (r.liqPrice-r.entryPrice);
    expect(equity).toBeCloseTo(.005*r.quantity*r.liqPrice,8);
  });
  it("warns if hypothetical liquidation precedes the stop and counts the opening fee in required cash", () => {
    const r=calculate({...base,leverage:"50", stopLoss:"105000"});
    expect(riskChecks(r).find(c=>c.title==="止损方向")?.level).toBe("warn");
    expect(riskChecks({...r,marginRequired:r.accountTotal,openFee:1})[0].level).toBe("danger");
  });
  it.each(["long","short"] as const)("automatic %s target never rounds to the wrong side of 3R", direction => {
    const r=calculate({...base,direction,entryPrice:"100",stopLoss:direction==="long"?"95.123":"105.123",takeProfit:""});
    expect(r.riskRewardRatio).toBeGreaterThanOrEqual(3-1e-12);
  });
  it("1x long has no strictly positive liquidation price under these specific assumptions", () => {
    expect(calculate({...base,direction:"long",stopLoss:"95000",takeProfit:"116000",leverage:"1"}).liqPrice).toBe(0);
  });
  it("accepts the legacy record schema without transformation", () => {
    expect(validHistory([legacyCalculate(base)])).toBe(true);
  });
  it("rejects corrupt storage and non-finite values", () => {
    expect(validHistory({})).toBe(false);
    expect(validHistory([{ ...calculate(base), positionValue: null }])).toBe(
      false,
    );
  });
});
