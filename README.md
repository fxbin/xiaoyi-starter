# XiaoYi Starter (`v0.13.0`)

我自持源码的海外独立开发建站模板工程，采用**双轨统一入口**（方案 A）：
- **轻量静态三站（`lite` / `wiki` / `tool`）**：留在 `xiaoyi-starter` 自研精简内核（基础站无后端，首页静态依赖预算为 35 或 140 KiB gzip）。
- **全栈 SaaS 站（`saas`）**：直接编排锁定版本的官方 **A7s Builder v1.8.0**（commit `88de6702858e4d7497622851ee4fbb059d715b75`，`modules/commerce`）+ **XiaoYi 叠加层**（`og-card.png`、IndexNow、GEO 核查、`designbookmark` + `motion.css`、`docs/internal/` 隔离），按上游 `upgrade.mjs --plan` 逐版核对。

> 上游版本对比、逐文件复用与升级方法见 [UPSTREAM.md](UPSTREAM.md)。
> 账号、订阅、积分、D1/R2 等 SaaS 扩展路径与可选支付套件说明见 [docs/saas-expansion.md](docs/saas-expansion.md)。
> 给后续 AI 的立项需求表见 [docs/new-site-intake.md](docs/new-site-intake.md)。
> 内部调研与运营复盘类文档（含上线后 GEO 复查手册）仅保留在本机 `docs/internal/`（已加入 `.gitignore`，不提交进 Git，不随新站分发）。

## 模拟经营 Wiki

```bash
pnpm ui:find '模拟经营' --template wiki
pnpm create:site --config examples/wiki-farm.json --target ../honeybrook --plan
pnpm create:site --config examples/wiki-farm.json --target ../honeybrook
```

[农场配置](examples/wiki-farm.json) · [换站与计价规则](templates/wiki-farm/docs/farm-wiki.md)。wiki.profile=farm 生成日历、净额对比和送礼反查。无 profile 时保留普通 Wiki。game 只用于合成与材料图鉴。各站独立出包。

新生成的无商业功能 Wiki 预览站执行 `pnpm build && pnpm wiki:offline`。每次在站点 docs/internal 下新建离线目录，保留原始构建产物。将整个离线目录复制后打开 index.html。

## 游戏 Wiki 行业样例

```bash
pnpm ui:find '游戏图鉴' --template wiki
pnpm create:site --template wiki --config examples/wiki-game.json --target ../cinder-vale --plan
pnpm create:site --template wiki --config examples/wiki-game.json --target ../cinder-vale
```

[换站手册](templates/wiki-game/docs/game-wiki.md) · [配置样例](examples/wiki-game.json)。生成时选 wiki.profile=game。素材与资料为虚构演示，禁止原样上线。普通 Wiki 不带游戏数据。图鉴、配方与站内文章由站主维护。

## v0.13.0 产品体验与验收

- [设计规范](templates/shared/docs/ui-system.md) · [组件任务目录](templates/shared/docs/ui-patterns.json) · [评分与多轮题库](docs/ui-review.md)。
- 先用 `pnpm ui:find '目录收藏'` 选例。新站 AGENTS.md、CLAUDE.md、GEMINI.md 共用设计入口。
- `pnpm ux:check --target ../my-site --themes` 查看六种方向。再用 `pnpm ui:score --target ../my-site` 汇总自动检查。人工 40 分独立记录。
- `pnpm ui:upstream` 只读比对 Astryx 三个包的版本。默认不安装 Astryx。

- [设计方向、同意管理与统计](templates/shared/docs/experience.md) · [站点维护](docs/maintenance.md)。
- 静态站在 theme.direction 选 utility、editorial、gallery、professional、playful 或 premium。指定 --design 时保留选择。
- 母工程可执行 `pnpm ux:check --target ../my-site`。独立静态站执行 `pnpm build && pnpm launch:check && pnpm ux:check`。验收需要本机 Chrome。
- SaaS 先启动本地站，再从母工程执行 `pnpm ux:check --target ../my-saas --origin http://127.0.0.1:5173`。按打印的实际端口填写。示例为本机报价试算，业务页由站主维护。
- 轻量站默认不发统计。可选第一方匿名事件按 UTC 日累计。广告收益可导入周报。真实用户数、实付金额、广告收入仍按后台证据核对。
- 下文的零脚本与体积描述指未开启商业化的基础站。打开生产广告或统计会增加许可脚本。

## v0.11.0 轻量站变现

- Tool 买断使用 examples/tool-paid-waffo.json 或 --with-payments waffo。先 pnpm build，再 pnpm payment:preview。详见 [一次性购买](templates/one-time/docs/one-time.md)。Dodo 保留原基础套件。
- Wiki 和 Lite 可选 --with-ads adsense 或 --with-ads adsterra。示例为 examples/wiki-adsense.json 和 examples/wiki-adsterra.json。详见 [广告与同意管理](templates/ads/docs/ads.md)。预览仅占位。按站二选一。
- 默认关闭。轻量站不接受订阅。真实商户、广告账户和发布单独授权。

## v0.10.0 维护入口

从 [维护手册](docs/maintenance.md) 开始。运行 `pnpm upstream:check` 核对最新稳定版，`pnpm upstream:diff` 列改动，`pnpm upstream:verify` 在隔离目录从旧版演练到锁定版。运行 `pnpm upstream:weekly --verify-new` 生成中文周报，仅发现新版时演练候选。所有命令均保留当前版本锁。

`pnpm sites:status` 自动发现同级目录的站点，并列出主动登记的库外项目。需求确认时在创建配置前运行 `pnpm sites:start --target ../my-site --goal "用户要完成的动作"`。验收和生产反馈分别用 `sites:ready` 和 `sites:feedback` 登记。静态共享层用 `sync:plan`，SaaS 自有扩展用 `overlay:plan`。

## 首次使用与升级边界

- 静态站自带 pnpm-lock.yaml。首次安装用 `pnpm install --frozen-lockfile`。Lite 和 Wiki 共用一套依赖，Tool 单独维护，选择 Waffo 时使用含 SDK 的锁。更新模板依赖参见 [锁文件维护](scripts/locks/AGENTS.md)。
- `sync:site` 只接受有有效基线的 XiaoYi 静态站。对方主动删除的文件算本地修改，模板同时改动则报告冲突。同步不会恢复删除项，不更新站点自己的依赖。遇到链接或非普通文件先停止核对。
- SaaS 预演遇到空缓存会返回 `planScope: overlay-only`，只核对本地配置与叠加清单。完整预演需要提供干净的指定提交 Git 检出或现有缓存。实际创建可按固定提交拉取。异常缓存原样保留。增加 marketing 等模块仍会带上 Commerce。
- SaaS 默认使用 A7s 的 `testProtection` 禁止收录。此开关同时影响账号初始化与本地交易模拟。新站首页使用可编辑的 ProductHome，发布前核对定价及任务。上游升级预演会将 `tests/e2e-commerce/vite.e2e.config.ts` 列为手动合并项。查看 [SaaS 操作说明](templates/saas-overlay/docs/xiaoyi-saas-guide.md)。
- 现有站点不会自动获得这些改动。对旧预览站，检查生成站的 `site.config.json` 中 `testProtection` 和实际返回的 robots 元数据。旧静态站从自己的清单生成锁文件，保留业务依赖。

## 1. v0.9.0 核心升级（方案 A：`--template saas` 改为复用官方 A7s Builder v1.8.0 Commerce）

- **移除 v0.8.0 自研精简 SaaS 后端**（`templates/saas/`），不再重复造账号/账本/结算/拒付轮子。
- **改为原生编排官方 A7s Builder v1.8.0（`scripts/lib/a7s-saas.mjs`）**：自动校验或拉取锁定提交 `88de6702858e4d7497622851ee4fbb059d715b75` 至本机缓存 `~/.cache/xiaoyi-starter/a7s-builder-88de6702858e`（也可用 `--a7s-source <path>` 指定本地检出），调用官方 `scripts/create.mjs --modules commerce`（可通过 `--a7s-modules` 按需扩展 `marketing`、`sandbox`、`media` 等）。
- **站点与测试配置（`templates/saas-overlay/`）**：
  - **原字节保留**上游 `starter.json`（`generator: "a7s-builder"`）与全部 15 个不可变迁移 `commerce/migrations/0001..0015`，**不删除/覆盖**任何上游脚本与依赖。
  - 新站保留上游首页路由头，替换占位组件，并追加 `xiaoyi.overlay.json`、`public/og-card.png`（1200×630）、`apple-touch-icon.png`（180×180）、`manifest.webmanifest`、`src/styles/motion.css`、可选 `designbookmark` `DESIGN.md` 编译结果、`docs/internal/` `.gitignore` 规则，以及 `xiaoyi:check`、`verify:live`、`seo:indexnow` 三个增量脚本。
  - `xiaoyi-starter sync:site` 自动拦截 `generator: "a7s-builder"` 项目，提示改用上游官方 `A7s scripts/upgrade.mjs` 升级。

## 2. v0.8.0 既有能力（`wiki` 知识库模板与支付套件解耦）

- **新增 `wiki`（Markdown 知识库 / Wiki 站）**：纯静态零后端架构；三栏文档布局（左侧栏分组树、中间正文、右侧粘性目录 TOC），内置零依赖安全 Markdown 编译器（转义原始 HTML、拦截 `javascript:` 链接、提取标题锚点）、`[[slug]]` 双向链接与自动反向链接（断链直接阻断构建）、上一篇/下一篇导航、离线 `search-index.json` 即时搜索（支持 `/` 与 `Escape` 快捷键）、RSS 2.0、多语言内容覆盖与 `<details>` 零 JS 移动端导航，首页闭包严格控制在 **< 35 KB gzip**。
- **支付套件兼容增强（`templates/payments/`）**：供 `lite`/`wiki`/`tool` 按需通过 `--with-payments waffo|dodo` 启用，`payment-routes.ts` 动态按需加载 Waffo SDK，Dodo 站不安装、不引入 `@waffo/pancake-ts`。

## 2. v0.7.0 既有升级（静态多语言路由、内置三语字典与双向 `hreflang` 门禁）

- **参考 `game-site-starter` 物理目录式多语言路由（`src/lib/i18n.ts`）**：默认语言保留根路径（`/`、`/privacy/`、`/skills/<slug>/`），次语言输出独立物理目录（如 `/zh-CN/`、`/ja/privacy/`、`/zh-CN/rss.xml`）；单语言站保持 0 前缀、0 切换器、0 `hreflang`。
- **内置 `en` / `zh-CN` / `ja` 等键 UI 字典**：Lite 与 Tool 均自带零依赖多语言字典（含 `translationPending` 诚实提示，Client JS 仅读取当前页面 `data-locale` 与 DOM 模板，不重复打包字典）；支持 `site.config.json` `locales` 覆盖和建站参数 `--locales en,zh-CN,ja`。
- **双向对称 `hreflang` 与语言级唯一性门禁（`check-site.mjs`）**：按 `<html lang>` 分桶检测标题/描述重复；多语言 `live` 构建自动校验各语言落地页 `<html lang>`、全页 `hreflang` + `x-default`、双向对称互链及 `sitemap.xml` `xhtml:link`。
- **多语言示例配置**：新增 [examples/directory-i18n.json](examples/directory-i18n.json)（双语生产目录）与 [examples/tool-i18n.json](examples/tool-i18n.json)（中英日三语工具站）。

## 2. v0.6.0 既有升级（可选支付套件 + 外链容错 + 本地 HTTP 实测闭环）

- **按需启用支付套件（`templates/payments/`，默认关闭）**：默认 Lite / Tool 保持零支付依赖；仅当明确传 `--with-payments waffo`（默认首选，基于 `@waffo/pancake-ts@0.29.0` RSA-SHA256 验签）或 `--with-payments dodo`（备选，零依赖 Standard Webhooks HMAC-SHA256 验签）时注入。包含四态订单隔离（`simulation` / `sandbox` / `live_self_test` / `live_customer`）、建表 SQL、`.dev.vars.example`、`pnpm waffo:setup --dry-run` 与零网络真签名演练 `pnpm payment:simulate`；`check-site.mjs` 自动扫描前端产物防止支付私钥标识泄漏。
- **外链巡检弹性容错（`check-links.mjs`）**：新增 `--transport=auto|fetch|curl`、重试退避与 `curl` 回退，降低并发访问 GitHub 时的 TLS 闪断误报，将确认 4xx/5xx 死链（`broken`）与网络波动（`error`）分开统计。
- **本地 HTTP 实测套件（`live-scripts.test.mjs`）**：`verify-live.mjs` 支持 `--allow-local-test --origin=...`（默认正式模式仍严格拦截 `localhost`/`http://`），真实起本地 HTTP 服务覆盖 `verify:live`（含 `cf-ray` 检测）与 `submit-indexnow.mjs`（202 JSON 负载与 500 非阻塞告警）。

## 3. v0.5.0 既有升级（三层 GEO 上线前置校验 & IndexNow 完整闭环）

- **机器硬门禁（`check-site.mjs`，零外网）**：新增 `robots.txt` AI 爬虫策略与 IndexNow key 可达性校验、全站 BFS 可达性（**0 孤立页**、点击深度 `> 3` 告警）、全站 `<title>` / `<meta name="description">` 唯一性与长度检查、标题层级与 `<img>` `alt` 检查、无脚本正文最小可读量底线（≥ 120 字符），以及 `WebSite` + `Organization` JSON-LD 品牌实体校验。
- **配置与实体增强**：支持可选 `brand.sameAs`（仅放行真实官方 `https://` 档案）与 `seo.aiCrawlers`（`"allow"` / `"block"`，公开站默认放行）；Lite `404.html` 提供静态分类恢复入口，Tool `404.html` 提供首页与隐私入口。
- **IndexNow 全生命周期闭环**：公开生产站建站时自动生成每站唯一 `public/<32-hex>.txt`（preview/noindex/占位域名站禁止生成并拒绝 `indexnow:init`）；`submit-indexnow.mjs` 支持 `--from-dist` / `--sitemap-file` 离线预演；新增 `pnpm verify:live`（上线后校验 `/`、`/robots.txt`、`/sitemap.xml` 与 `/<key>.txt` 返回 200）；CI 参考流已串联 `build:live → deploy → verify:live → indexnow --dry-run → non-blocking submit`。
- **6 维 `launch-audit` 核查单**：升级为 `responsive -> theme -> seo-geo -> perf -> security -> indexnow-ops`，内置 Cloudflare AI Crawl Control 面板核查提醒与 GSC + Bing Webmaster Tools 登记步骤。

## 4. v0.4.0 既有升级（P0 生产与运营基线）

- **静态 PNG 社交分享图与 PWA 基础图标（修复 SVG OG 图盲区）**：内置 `@resvg/resvg-js` 与构建期 OFL-1.1 静态 TTF 字体（位于 `scripts/og-fonts/`，不进入前端包预算），在建站时与站内 `pnpm brand:assets` 中离线生成 `og-card.png`（1200×630）、`apple-touch-icon.png`（180×180）与 `manifest.webmanifest`；补齐 `og:image:type/width/height/alt`、`theme-color`；`live` 模式拒绝 `.svg` 作为 `og:image`。
- **生成站内置 CI 门禁**：随每个生成站自动下发 `.github/workflows/ci.yml`（push/PR 自动跑 `lint`、`typecheck`、`test`、`security:scan`、`build`、`budget:check`、`deploy:check`），附注释态 Cloudflare 部署与 IndexNow 预演参考。
- **跨多站共享层增量同步（`pnpm sync:plan` / `pnpm sync:site`）**：每个新站的 `starter.json` 自动记录 `managedFiles` SHA-256 基线；母工程修复共享层后可只读审查差异，或安全快进未修改的文件（绝不覆盖冲突与本地改动）。
- **生产安全头与静态死内链校验**：`preview` 与 `live` 均输出全局 `/*` 安全响应头（`asset-headers.ts` 预留 1 条规则预算，总规则 ≤ 100）；`check-site.mjs` 新增全站静态内链、资源路径及同源 `hreflang` 目标存在性扫描。
- **Lite 目录站零后端运营三件套 & 结构化数据**：新增 `pnpm check:links` 死链巡检脚本（支持 `--dry-run` / `--markdown` / `--json`）；支持可选 `directory.submitUrl` / `reportIssueUrl`（仅放行 `https://` / `mailto:`）；自动生成 `/rss.xml` 与 sitemap `lastmod`；补齐 Lite `ItemList`/`BreadcrumbList` 与 Tool `WebApplication` `offers`（`price: "0"`）。

## 5. v0.2.0 / v0.3.0 既有能力（直接复用 A7s Builder v1.8.0）

- **`DESIGN.md` 规范化设计系统 & 离线 OKLCH 编译器**：引入 A7s 原版 6 层 CSS 令牌栈、10 套零紫色纯 MIT 内置预设（`vercel`、`apple`、`claude`、`airbnb`、`supabase`、`wise`、`ibm`、`clickhouse`、`posthog`、`resend`）、10 字体全量自托管 OFL-1.1 WOFF2、82 套 MIT 目录，并新增原创 **`designbookmark`** 单色发丝画廊预设（总计 **83 套 / 11 套离线可用**）。
- **随新站自动下发 `.agents/skills/`**：每个生成站自带 `design-theme`（设计规范手册）、`security-scan`（A7s 原版 410 行零依赖安全扫描 `scan.mjs`）和 `launch-audit`（5 维上线核查清单）。
- **Tool 模板直接复用 A7s Base UI 原语**：引入 `@base-ui/react` 封装的 `Button`、`Badge`、`Card`、`Input`、`Textarea`、`Table` 与 `EmptyState`（Lite 模板继续保持零 React 纯静态 HTML，分类/方法/隐私/404 页 **0 KB JS**）。
- **工程与性能护栏脚本**：复用 `asset-headers.ts`（自动生成 Cloudflare 不可变缓存 `_headers`，preview 自动前置合并 `X-Robots-Tag: noindex, nofollow`）、`dev-ports.mjs`（IPv4/IPv6 双栈端口顺延）、`bundle-budget.mjs`（静态首页闭包 gzip 预算校验）与 `install-source.mjs`（大陆时区自动提示 npmmirror 加速）。
- **轻量克制动效层 (`src/styles/motion.css`，v0.3.0)**：提炼自 `https://designbookmark.com/motion` 的 5 项零依赖 CSS + 极轻 DOM 微交互（滑动分类胶囊、复制图标变形与文字纵滚、`/` 快捷键闪按、按压微缩/开关回弹、统计数值变化微脉冲），严格遵循 `prefers-reduced-motion: reduce` 且已写入 `.agents/skills/design-theme/references/design-craft.md`；不引入第三方物理引擎。

## 6. 四种可用模板（`lite` / `wiki` / `tool` / `saas`）

| 模板 | 适用场景 | 打包与交互策略 | 示例配置 |
| --- | --- | --- | --- |
| **`lite`** | 内容站、导航站、资源目录站 | 静态预渲染全部 HTML；分类/方法/隐私/404 **0 KB JS**；首页与详情页仅加载极轻原生 TS | [examples/directory.json](examples/directory.json)（`designbookmark`） |
| **`wiki`** | Wiki、知识库、产品文档手册 | 静态 Markdown 编译 + 双向 `[[wikilinks]]` / 反向链接 / 三栏 TOC / 离线搜索 / RSS（**< 35 KB gzip**） | [examples/wiki.json](examples/wiki.json)（`designbookmark`） |
| **`tool`** | 纯浏览器端小工具（输入 → 处理 → Diff → 复制/下载） | 静态预渲染首屏壳与 5 行示例表；`/privacy/` 与 `/404.html` **0 KB JS**；复用 A7s Base UI 原语 + React 19 | [examples/text-tool.json](examples/text-tool.json)（`vercel`） |
| **`saas`** | 全栈 SaaS（账号、订阅、积分、拒付/退款） | **官方 A7s Builder v1.8.0 `modules/commerce`**（15 个不可变 D1 迁移 + Waffo/Dodo/Stripe + Admin）+ XiaoYi 叠加层 | [examples/saas-app.json](examples/saas-app.json)（`designbookmark`） |

## 7. 从零创建下一站的最短命令

> 运行环境：**Node.js >= 24.0.0**、**pnpm >= 10**（已实测 Node v24.15.0 + pnpm 11.17.0）。

```sh
# 1) 计划模式预演（零写入、不创建目标目录，同时校验 DESIGN.md 编译）
pnpm create:site --template lite --config examples/directory.json --design designbookmark --target ../xiaoyi-starter-verify/demo-directory --plan

# 2) 生成 Lite 目录站（默认使用内置示例）
pnpm create:site --template lite --config examples/directory.json --design designbookmark --target ../xiaoyi-starter-verify/demo-directory

# 3) 生成 Wiki 知识库站（支持 --locales en,zh-CN,ja 多语言）
pnpm create:site --template wiki --config examples/wiki.json --design designbookmark --target ../xiaoyi-starter-verify/demo-wiki

# 4) 生成 Tool 纯浏览器工具站（也可加 --design apple / ibm / claude 等一键换肤）
pnpm create:site --template tool --config examples/text-tool.json --target ../xiaoyi-starter-verify/demo-tool

# 5) 生成全栈 SaaS 站（编排官方 A7s Builder v1.8.0 Commerce + XiaoYi 叠加层）
pnpm create:site --template saas --config examples/saas-app.json --design designbookmark --target ../xiaoyi-starter-verify/demo-saas
cd ../xiaoyi-starter-verify/demo-saas && pnpm install && pnpm typecheck && pnpm security:scan && pnpm xiaoyi:check && pnpm dev

# 5b) 仅在明确需要收款时，按需为 Tool 注入 Waffo Pancake（默认）或 Dodo Payments（备选）
pnpm create:site --template tool --config examples/tool-paid-waffo.json --target ../xiaoyi-starter-verify/demo-tool-waffo

# 5c) 多语言站示例（Lite 双语 / Tool 三语 / Wiki 三语，也可加 --locales en,zh-CN）
pnpm create:site --template lite --config examples/directory-i18n.json --sample-only --target ../xiaoyi-starter-verify/demo-directory-i18n
pnpm create:site --template tool --config examples/tool-i18n.json --target ../xiaoyi-starter-verify/demo-tool-i18n
pnpm create:site --template wiki --config examples/wiki.json --locales en,zh-CN,ja --target ../xiaoyi-starter-verify/demo-wiki-i18n
```

## 8. 站点内常用规范命令

每个生成的独立站都自带以下脚本：

- `pnpm brand:assets`：修改 `site.config.json` 后离线重生成 `favicon.svg`、`og-card.svg`、`og-card.png`（1200×630）、`apple-touch-icon.png`（180×180）与 `manifest.webmanifest`
- `pnpm check:links -- --dry-run`（Lite）：离线列出待巡检的外部仓库/许可链接清单（去掉 `--dry-run` 执行真实外链探测）
- `pnpm design:use -- --list --curated`：查看 11 套离线纯 MIT 预设（含 `designbookmark`）
- `pnpm design:use -- <slug> --offline`：切换并离线编译新的 `DESIGN.md` + `src/styles/design-tokens.css`
- `pnpm design:compile`：修改根目录 `DESIGN.md` 后重新编译语义令牌并输出对比度审计
- `pnpm security:scan`：运行 A7s 确定性安全与密钥扫描
- `pnpm budget:check`：校验客户端首页静态闭包 gzip 体积预算（Lite 默认 35 KB，Tool 默认 140 KB）
- `pnpm build:live && pnpm deploy:check:live`：正式构建（拒绝占位域名、`noindex: true`、`.svg` OG 图与未清理占位词，并校验安全头与全部内链）
- `pnpm verify:live -- --dry-run`：离线预演生产健康与 IndexNow Key 校验清单（部署后去掉 `--dry-run` 执行真实公网冒烟检查）
- `pnpm indexnow:init` / `pnpm seo:indexnow -- --dry-run --from-dist`：按站生成独立 Key（仅公开生产站）与部署前离线 URL 预演（preview/noindex 自动跳过）

## 9. 多站同步与母工程自检

```sh
# 在仓库根目录执行
pnpm lint && pnpm test
pnpm sync:plan --target ../xiaoyi-starter-verify/demo-directory
pnpm sync:site --target ../xiaoyi-starter-verify/demo-directory --apply  # 仅快进无冲突的共享文件
```
