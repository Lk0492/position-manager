import { fmt, riskChecks, type Calculation } from "../lib/calculator";
function ModelNote() {
  return <details className="model-note">
    <summary>计算口径与限制</summary>
    <p>按 U 本位线性合约、开平仓均为 Taker 估算。每笔手续费按该笔成交价计算。止损预算不含滑点、跳空和资金费；不接入交易账户。</p>
    <p>强平仅展示单仓逐仓情景：固定维持保证金率 0.5%，无额外保证金和维持保证金速算额。不适用于全仓或组合账户，以交易所标记价格、仓位档位和真实强平价为准。</p>
  </details>;
}
type Metric = [label: string, value: string, note: string, tone?: string];

function MetricGrid({
  label, items, enter = false,
}: { label: string; items: Metric[]; enter?: boolean }) {
  return (
    <dl className={enter ? "metrics-grid result-steps" : "metrics-grid"} aria-label={label}>
      {items.map(([name, value, note, tone]) => (
        <div className="metric" key={name}>
          <dt className="metric-label">{name}</dt>
          <dd className={`metric-value ${tone ?? ""}`}>{value}</dd>
          <dd className="metric-note">{note}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Results({
  result: r,
  stale,
}: {
  result: Calculation | null;
  stale: boolean;
}) {
  if (!r)
    return (
      <section
        className="panel results empty-results"
        id="plan"
        tabIndex={-1}
        aria-label="计算结果"
      >

        <div className="panel-heading">
          <div><span className="eyebrow">计算结果</span><h2>仓位计划</h2></div>
          <span className="unit-tag">待计算</span>
        </div>
        <div className="position-hero">
          <div className="metric-label">估算名义仓位</div>
          <div className="position-amount" aria-label="尚未计算">— <small>USDT</small></div>
          <p>填好价格后点击「计算仓位」，这里会显示估算值。</p>
        </div>
        <div className="plan-placeholder">
          <span>所需保证金</span><span>—</span>
          <span>计划亏损预算</span><span>—</span>
        </div>
        <a className="jump-to-price" href="#entryPrice">前往开仓价格</a>
        <ModelNote />
      </section>
    );
  const checks = riskChecks(r),
    danger = checks.some((c) => c.level === "danger"),
    warn = checks.some((c) => c.level === "warn");
  const priceDigits =
    r.entryPrice < 1
      ? Math.min(14, Math.max(6, -Math.floor(Math.log10(r.entryPrice)) + 4))
      : 2;
  const overview: Metric[] = [
    [
      "所需保证金",
      `${fmt(r.marginRequired)} USDT`,
      `名义仓位 ÷ ${r.leverage}x 杠杆`,
      "neutral",
    ],
    [
      "计划亏损预算",
      `${fmt(r.maxLossAmount)} USDT`,
      `账户总额的 ${r.maxLossPct}%；实际损失可能超出预算`,
      "red",
    ],
    [
      "参考数量",
      fmt(r.quantity, r.qtyDecimals),
      `${r.symbol || "币"} · 名义仓位 ÷ 开仓价`,
    ],
    [
      "盈亏比",
      `${fmt(r.riskRewardRatio)}:1`,
      "止盈时估算净收益 ÷ 计划亏损预算",
      r.riskRewardRatio >= 3 ? "green" : "red",
    ],
  ];
  const detail: Metric[] = [
    [
      "止损距离",
      `${fmt(r.stopDistancePct, 4)}%`,
      `价差 ${fmt(Math.abs(r.entryPrice - r.stopLoss), priceDigits)}`,
      "red",
    ],
    [
      "止盈距离",
      `${fmt(r.profitDistancePct, 4)}%`,
      `止盈价 ${fmt(r.takeProfit, priceDigits)}`,
      "green",
    ],
    [
      "双边手续费",
      `${fmt(r.totalFee, 4)} USDT`,
      `开仓 ${fmt(r.openFee, 4)} + 止盈平仓 ${fmt(r.closeFee, 4)}；止损平仓费 ${fmt(r.closeFeeAtStop, 4)}`,
    ],
    [
      "实际止损成本",
      `${fmt(r.actualStopCostPct, 4)}%`,
      "止损距离 + 双边手续费",
      "red",
    ],
    [
      "保本价格",
      fmt(r.breakEvenPrice, priceDigits),
      "按双边 Taker 手续费估算",
      "neutral",
    ],
    [
      "止盈时估算净收益",
      `${fmt(r.expectedProfit)} USDT`,
      "止盈盈利 − 双边手续费",
      "green",
    ],
    [
      "真实杠杆",
      `${fmt(r.realLeverage)}x`,
      "名义仓位 ÷ 账户总额",
      r.realLeverage > 3 ? "red" : "",
    ],
    [
      "保证金占比",
      `${fmt(r.marginRatioPct, 1)}%`,
      "所需保证金 ÷ 账户总额",
      r.marginRatioPct > 30 ? "red" : "",
    ],
  ];
  return (
    <section className="panel results" id="plan" tabIndex={-1} aria-label="计算结果">

      <div className="panel-heading">
        <div>
          <span className="eyebrow">计算结果</span>
          <h2>仓位计划</h2>
        </div>
        <span
          className={stale ? "unit-tag" : `status ${danger ? "danger" : warn ? "warn" : "pass"}`}
        >
          {stale ? "待重新计算" : danger ? "存在风险" : warn ? "留意风险" : "检查通过"}
        </span>
      </div>
      {stale && (
        <div className="notice" role="status">
          参数已修改，请重新计算以更新结果。
        </div>
      )}
      <div className="result-tags">
        <span>{r.exchange}</span>
        <span>{r.symbol || "未指定币种"}</span>
        <span className={r.direction === "long" ? "green" : "red"}>
          {r.direction === "long" ? "↗ 做多" : "↘ 做空"}
        </span>
        <span>{r.leverage}x</span>
      </div>
      <div className="position-hero">
        <div className="metric-label">估算名义仓位</div>
        <div key={r.id} className="position-amount result-number" data-testid="position-value">
          {fmt(r.positionValue)} <small>USDT</small>
        </div>
        <div className="position-footer">
          <span>账户 {fmt(r.accountTotal)} USDT</span>
          <span>真实杠杆 {fmt(r.realLeverage)}x</span>
        </div>
        <div className="progress" aria-hidden="true">
          <i key={r.id} className="result-line"
            style={{ width: `${Math.min((r.realLeverage / 5) * 100, 100)}%` }}
          />
        </div>
      </div>
      <MetricGrid key={r.id} label="关键指标" items={overview} enter />
      <div className="liquidation">
        <div>
          <div className="metric-label">逐仓强平情景估算</div>
          <strong className="red">{r.liqPrice > 0 ? fmt(r.liqPrice, priceDigits) : "该假设下无正数解"}</strong>
        </div>
        <p>
          维持保证金率按 0.5% 估算，
          <br />
          不是交易所实时强平价。
        </p>
      </div>
      <div className="risk-heading">
        <h3>逐条风险检查</h3>
        <span>{checks.filter((c) => c.level === "pass").length} / {checks.length} 通过</span>
      </div>
      <div className="risk-checks">
        {checks.map((c) => (
          <div className={`risk-item ${c.level}`} key={c.title}>
            <span className="risk-icon">
              {c.level === "pass" ? "✓" : c.level === "danger" ? "×" : "!"}
            </span>
            <div>
              <strong>{c.title}</strong>
              <p>{c.text}</p>
            </div>
          </div>
        ))}
      </div>
      <details className="metric-disclosure">
        <summary>详细指标 <span>（{detail.length} 项）</span></summary>
        <MetricGrid label="详细指标" items={detail} />
      </details>
      <ModelNote />
      <div className="notice recovery-note">
        若账户按预算亏损 {r.maxLossPct}%，需上涨{" "}
        {fmt((r.maxLossPct / (100 - r.maxLossPct)) * 100)}%
        才能回到原余额。估算未计滑点或跳空，实际亏损可能更高。
      </div>
    </section>
  );
}
