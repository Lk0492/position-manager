# 仓位管理器

给定账户余额、可承受的亏损比例和止损距离，估算一笔交易的名义仓位、保证金和数量。**这是计算器，不是交易终端**：不读行情、不连接账户、不会下单。React 19 + TypeScript 编写，Vite 构建为可离线使用的网页（PWA）。

## 第一次使用

1. 在「参数」选方向，填账户总额并设置单笔风险预算。交易所名称与手续费预设是独立字段，费率不会按实时账户自动更新。
2. 填开仓价格与止损价格。做多的止损要低于开仓价，做空则要高于开仓价。只想试试看？在价格为空时点「填入示例价格」，不会覆盖已输入的价格或自动保存记录。
3. 点击「计算仓位」，在「结果」先看名义仓位、保证金、计划亏损预算、参考数量和盈亏比。风险检查始终显示；需要看手续费、保本价等时，再展开「详细指标」。成功的计算会进入本机「历史」。更改参数后请重新计算。

**核对示例，不是行情或下单建议：** 保留默认做空、账户 1,450 USDT、风险预算 2%、杠杆 2 倍、Taker 费率 0.045%，填入开仓价 100、止损价 105。此时亏损预算为 29.00 USDT，估算名义仓位 **569.49 USDT**，所需保证金 **284.75 USDT**，自动止盈价 **84.64**。预算不等于真实损失上限，滑点、跳空等可能让损失更高。

**按目的阅读：** [在电脑上运行](#本地开发) · [如何估算](#计算口径) · [历史在哪里](#数据兼容与迁移) · [服务器部署与回滚](#部署在本机)。只是本地试用，不需要配置服务器、域名或备案。

## 功能

- 账户风险预算、做多 / 做空仓位、保证金、真实杠杆、数量计算。
- 币安、OKX、Bybit、火币和独立手续费预设；支持自定义 Maker / Taker 费率（含零费率）。
- 自动生成目标盈亏比 3:1 的止盈价格，也可手动输入。
- 保本价格、净盈利、预估爆仓价格和七项风险检查。
- 币种添加、删除、点击使用、拖动排序；键盘 Alt + 左右方向键也可调整顺序。
- 最近 100 条计算历史、方向筛选、单条 / 批量删除和清空。
- Excel 导出保留「计算明细」「统计摘要」两个工作表。
- 手机布局、添加到主屏幕、PWA 离线计算与离线 Excel 导出。

## 本地开发

检出要运行的分支，然后进入同时包含 `package.json` 和 `mise.toml` 的目录。本项目在浏览器里运行，只用 Node 构建；不需要 Java、Python、数据库、交易所账户或 API 密钥。

**使用 mise（推荐）。** 按[官方说明](https://mise.jdx.dev/installing-mise.html)安装 mise 后，先看一眼仓库的 `mise.toml`：它只固定 Node.js `24.24.0`，不含安装钩子、环境变量或全局设置。然后运行：

~~~bash
mise install
mise exec -- node --version     # 应为 v24.24.0
mise exec -- npm ci
mise exec -- npm run dev
~~~

打开终端显示的网址（默认 `http://127.0.0.1:5173`）。`mise exec --` 不要求修改 shell 启动文件。`mise` 选择 Node，`npm ci` 按 `package-lock.json` 安装应用依赖；首次安装需要联网：当前锁文件从 `registry.npmmirror.com` 下载常规 npm 包，从 `cdn.sheetjs.com` 下载 Excel 库。只开放默认 npm registry 不够；安装 Node 时还需允许对应的 Node 下载源。已有相同版本的 Node 时，也可不装 mise，直接用 `npm ci` 和 `npm run dev`。

**验证。** 在同一目录另开终端，先跑单元测试，再构建生产包。浏览器测试读取 `dist/`，所以不能跳过构建：

~~~bash
mise exec -- npm test
mise exec -- npm run build
mise exec -- npx playwright install chromium
mise exec -- npm run test:e2e
~~~

Linux 环境如果缺少 Chromium 的系统依赖，请由环境管理员配置镜像；日常开发不需要修改系统软件。线上只需托管构建产物 `dist/`。在其他 Java 或 Python 仓库单独维护自己的 `mise.toml`，不要为那些项目改这里的 Node 版本。

`tests/legacy.html` 是重构前的源码快照，仅用于测试，不会打包发布。测试保留旧版历史快照读取，并用独立现金流等式核对多空方向、各费率预设和自定义费率。

## 计算口径

```text
风险预算 B = 账户总额 × 最大亏损比例
E = 开仓价，S = 止损价，T = 止盈价，f = 单次 Taker 费率（小数），d = 做多 +1 / 做空 −1
数量 Q = B ÷ (|E − S| + f × (E + S))
名义仓位 = Q × E；初始保证金估算 = Q × E ÷ 设定杠杆
止损平仓费 = Q × S × f；止盈平仓费 = Q × T × f
止盈净收益 = Q × [d × (T − E) − f × (E + T)]
保本价 = E × (1 + d × f) ÷ (1 − d × f)
盈亏比 = 止盈净收益 ÷ B
```

新记录按[币安 USDⓈ-M 每笔成交费用说明](https://www.binance.com/en/support/faq/detail/98488a516eb84e3eb34605683dffd554)分别按开仓、止损或止盈成交额计费，不假定平仓费等于开仓费。旧记录保留原数值，不会重算。费率预设不是账户实时报价。

**强平不是报价。** 这里只展示线性逐仓单仓、额外保证金为 0、固定维持保证金率 0.5%、维持保证金速算额为 0 的情景。依据是保证金权益与维持保证金相等；[币安官方计算说明](https://www.binance.com/en/support/faq/detail/b3c689c1f50a44cabb3a84e663b81d93)还需要标记价格、真实档位、钱包和其他仓位。未模拟滑点、资金费用、交易所价格档位与数量步长。不得把本结果当真实强平价或可下单数量。

重构修复了：空止盈触发初始化错误、自定义 0 费率被默认值覆盖、低于 1 的价格自动止盈精度不足、非有限数字进入计算。普通价格的自动止盈仍沿用两位小数，极窄止损下四舍五入后不一定精确等于 3:1。

## 备案页脚配置

备案页脚是独立组件 `src/components/SiteFooter.tsx`，样式位于同目录的 `SiteFooter.module.css`。备案信息位于页面最底部居中，点击后在新标签页打开工信部备案网站。

集中配置位于 `src/config/site.ts`：

```ts
export const filingConfig = {
  enabled: true, // true：默认显示备案栏；false：全站关闭备案栏
  number: "桂ICP备2026024052号", // 如网站备案号带 -1 等后缀，在这里填写完整号码
  url: "https://beian.miit.gov.cn/",
};
```

修改配置后，执行 `./deploy/deploy.sh` 发布。关闭备案栏不影响工具原有页脚、计算或历史记录。已经打开的 PWA 需要接受页面上的新版本提示，才能使用新配置。

单次访问 / 分享可使用以下链接：

- 正常显示：`https://btc.imkai.xyz/`
- 隐藏备案栏：`https://btc.imkai.xyz/?filing=0`
- 恢复显示：去掉 `filing=0`，或访问 `https://btc.imkai.xyz/?filing=1`

链接参数只影响当前链接，不写入浏览器存储，也不改变其他访问者的默认显示。全站配置为 `enabled: false` 时，链接参数不能重新开启备案栏。隐藏只控制页面呈现，公开前端源码中的备案号仍可被查看。

## 数据兼容与迁移

继续使用旧版 `positionCalcHistory` 和 `positionSymbolList` 键及记录字段。同一浏览器、同一源（协议 + 域名 + 端口）的历史可直接读取。损坏的数据不会在启动时被空数组覆盖；读取失败时暂停写入，并显示提示。

**从 GitHub Pages 更换到自定义域名后，浏览器无法自动读取旧域名的 localStorage。** 请先在旧站导出 Excel 留档。当前 Excel 导出不提供导入恢复功能；需要继续使用原记录时，可通过浏览器开发者工具将旧站这两个键的 JSON 值复制到新站同名键，再刷新页面。

存储不可用或额度不足会显示提示。请定期导出重要记录；清理浏览器数据、隐私模式或更换设备可能导致记录丢失。

## 部署在本机

源码：`/root/position-manager`。

生产部署无需 Docker。Vite 构建静态文件，由一个使用 Node.js 标准库的轻量服务托管，systemd 管理开机启动与失败重启；Caddy 负责域名、压缩、反向代理和自动 HTTPS。

```text
https://btc.imkai.xyz
        ↓ Caddy :443
http://127.0.0.1:4178
        ↓ position-manager.service
/var/www/position-manager/current → releases/<发布版本>
```

初次安装 Caddy 后，以 root 执行：

```bash
npm ci
./deploy/deploy.sh
install -m 644 deploy/Caddyfile /etc/caddy/Caddyfile
caddy fmt --overwrite /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy
```

已有其他 Caddy 站点时，应把 `deploy/Caddyfile` 中的站点块合并到现有配置。DNS 必须指向本机公网地址，TCP 80、443 必须可达。若使用 Cloudflare 代理，建议选择 SSL/TLS「完全（严格）」模式，避免「灵活」模式的重定向循环。不要设置缓存所有 HTML 或 Service Worker 的规则。

后续发布：

```bash
cd /root/position-manager
npm ci
npm test
./deploy/deploy.sh
```

发布脚本使用版本目录和原子软链接切换，保留旧版本用于回滚，并保留旧哈希资源供尚未更新的客户端使用。Service Worker 由构建生成，离线资源包含 Excel 模块；有更新时在页面提示，用户确认后刷新。

```bash
systemctl status position-manager caddy
journalctl -u position-manager -u caddy -n 80 --no-pager
ls -lt /var/www/position-manager/releases
```

回滚时，将 `current` 原子切换到指定旧版本，再重启服务：

```bash
ln -s /var/www/position-manager/releases/<旧版本> /var/www/position-manager/rollback.next
mv -Tf /var/www/position-manager/rollback.next /var/www/position-manager/current
systemctl restart position-manager
```

客户端已缓存新版时，需要接收对应的 Service Worker 更新；服务器回滚不会立即替换所有离线客户端的缓存。

## 目录结构

```text
src/theme.css         跟随系统的浅色/深色语义配色与高对比度适配
src/styles.css        基础布局与组件样式
src/appearance.css    参考 A 方案的字号、间距与响应式细节
src/components/       表单、结果、历史、PWA 更新提示
src/lib/calculator.ts 无界面依赖的计算公式、校验、风险检查
src/lib/storage.ts    兼容旧记录的本地存储
src/lib/export.ts     Excel 明细与摘要导出（按需加载）
public/               图标和原有静态图片
vite.config.ts        React 与 PWA 构建配置
tests/                旧版对照测试与浏览器端到端测试
deploy/               静态服务、systemd、Caddy 和发布脚本
```

## 外观与深色模式

**设计稿式绘制。** 从无锚点首页打开，先画辅助线与四角测量框，再写入原生文字，部件摊开归位。蓝色标牌按当前布局显示正在绘制的宽 × 高（CSS 像素）。首屏短暂错峰；下面的组件进入视口后自动完成绘制，不需要继续滚动。滚到底时立即收笔，回滚不再遮字。交互会立即显示所需区域，也可按 Esc 或「跳过绘制」。减少动态、强制颜色、深链接和打印直接显示全文；交易风险与已有数据不等待绘制。

如果已发布新分支却还看到旧版，只需检查主机检出的提交、重新构建并发布 `dist/`。已打开的 PWA 需要接受更新后刷新；请不要为了看动效清空站点数据，因为计算历史仅保存在浏览器。

页面默认用 `prefers-color-scheme` 跟随操作系统；顶部“外观”可手动选择浅色、深色或跟随系统。手动选择保存在 positionAppearance 中，首屏提前应用，刷新不闪回系统配色。`color-scheme: light dark` 让原生控件、下拉菜单和滚动条也使用系统外观；HTML 中分别声明浅色/深色浏览器栏颜色。标题与普通数值统一使用中性色，红绿仅用于风险和盈亏语义。主题色集中在 `src/theme.css`，组件禁止直接写浅色专用背景或字体颜色。

深色采用石墨色背景、分层卡片与更明亮的提示文字，输入框、警告、历史选中行、更新通知、页脚与图标均适配。`prefers-contrast: more` 提升边界和次要文字对比度。PWA manifest 的启动背景使用静态浅色兜底；部分系统的安装图标与启动屏显示由系统决定，页面载入后始终跟随当前系统配色。

验证包括两种配色下的桌面/手机显示、关键文字至少 4.5:1 对比度、选中与错误状态、系统实时切换时输入/历史保留，以及深色离线重载。浏览器测试入口：`npm run test:e2e`。

设计参考：

- [Apple Dark Mode 设计规范](https://developer.apple.com/design/human-interface-guidelines/dark-mode)
- [Apple 官网](https://www.apple.com/) 的中性色文字层级
- [MDN color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme)

## 滚动与动态效果

首页不是整页淡入：按真实元素范围先画辅助线、四角框与宽高标尺，再按字素显出文字，错峰摊回原位。真实输入与金融数值不会被逐字替换。点击或聚焦表单立即结束该区的绘制；风险状态、历史数值不被遮住。计算后的小反馈只在新结果提交时播放，不关闭已展开的明细。

保留浏览器原生滚动与惯性。IntersectionObserver 与滚动事件只负责触发检测；组件首次进入视口后，由 requestAnimationFrame 的独立时间轴完成描框、显字、退场。整体绘制为初版 2.5 倍速（上版的 2 倍）：正文单段约 648ms，外框约 760ms，短错峰设上限，正常视口内单次新到达批次在约 1.07 秒内结束。用户停止滚动时继续画完；快速划过已经触发的组件直接收笔，未见过的组件仍可正常进入，已完成的内容不会因回滚再次隐藏。抵达实际页底及无滚动空间时，当前视窗中的辅助框与文字立即完整显示。requestAnimationFrame 合并读写，不用滚轮或 touchmove 劫持。尺寸与排版变化时重新测量；桌面与手机的数字都来自当前 CSS 像素。绘图面不捕获指针；无观察器、减少动态、强制色彩、深链接与打印时保持静态。支持 Custom Highlight API 时逐字显示原生文字；不支持时对静态文字采用裁切降级，不影响可读性。

交互参考：[Winc 官网](https://winc.si/zh-cn/) 的测量框、分组出现与纵横导线；[Apple 色彩规范](https://developer.apple.com/design/human-interface-guidelines/color) 用克制的强调色区分主操作；[OpenAI](https://developers.openai.com/api/docs/quickstart) 与 [Anthropic](https://platform.claude.com/docs/en/get-started) 的快速开始则把可运行示例与详细说明分开。采用这些原则，不引入其代码、字体或美术资产。

时间问候栏独立更新时钟，避免每秒使表单、计算结果和最多 100 条历史记录一起重新渲染。PWA 在返回页面、网络恢复及定时间隔检查更新，同一分钟内合并检查，发现新版后继续由用户点击“更新”，不会自动刷新未完成的输入。


版本号显示在页脚，便于确认当前页面是否已更新。/sw.js 返回 no-store，并添加 CDN-Cache-Control、Cloudflare-CDN-Cache-Control，避免更新入口被 CDN 当作普通 JS 缓存。若 CDN 有更高优先级的强制缓存规则，还需要调整该规则；部署后应检查公网响应头。
