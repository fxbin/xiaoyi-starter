# 早期版本记录

[返回当前使用说明](../README.zh-CN.md)

保留原 README 中 v0.2 至 v0.9 的设计与演进记录。历史数字和命令只适用于相应版本。

## v0.9.0 核心升级（方案 A：`--template saas` 改为复用官方 A7s Builder v1.8.0 Commerce）

- **移除 v0.8.0 自研精简 SaaS 后端**（`templates/saas/`），不再重复造账号/账本/结算/拒付轮子。
- **改为原生编排官方 A7s Builder v1.8.0（`scripts/lib/a7s-saas.mjs`）**：自动校验或拉取锁定提交 `88de6702858e4d7497622851ee4fbb059d715b75` 至本机缓存 `~/.cache/xiaoyi-starter/a7s-builder-88de6702858e`（也可用 `--a7s-source <path>` 指定本地检出），调用官方 `scripts/create.mjs --modules commerce`（可通过 `--a7s-modules` 按需扩展 `marketing`、`sandbox`、`media` 等）。
- **站点与测试配置（`templates/saas-overlay/`）**：
  - **原字节保留**上游 `starter.json`（`generator: "a7s-builder"`）与全部 15 个不可变迁移 `commerce/migrations/0001..0015`，**不删除/覆盖**任何上游脚本与依赖。
  - 新站保留上游首页路由头，替换占位组件，并追加 `xiaoyi.overlay.json`、`public/og-card.png`（1200×630）、`apple-touch-icon.png`（180×180）、`manifest.webmanifest`、`src/styles/motion.css`、可选 `designbookmark` `DESIGN.md` 编译结果、`docs/internal/` `.gitignore` 规则，以及 `xiaoyi:check`、`verify:live`、`seo:indexnow` 三个增量脚本。
  - `xiaoyi-starter sync:site` 自动拦截 `generator: "a7s-builder"` 项目，提示改用上游官方 `A7s scripts/upgrade.mjs` 升级。

## v0.8.0 既有能力（`wiki` 知识库模板与支付套件解耦）

- **新增 `wiki`（Markdown 知识库 / Wiki 站）**：纯静态零后端架构；三栏文档布局（左侧栏分组树、中间正文、右侧粘性目录 TOC），内置零依赖安全 Markdown 编译器（转义原始 HTML、拦截 `javascript:` 链接、提取标题锚点）、`[[slug]]` 双向链接与自动反向链接（断链直接阻断构建）、上一篇/下一篇导航、离线 `search-index.json` 即时搜索（支持 `/` 与 `Escape` 快捷键）、RSS 2.0、多语言内容覆盖与 `<details>` 零 JS 移动端导航，首页闭包严格控制在 **< 35 KB gzip**。
- **支付套件兼容增强（`templates/payments/`）**：供 `lite`/`wiki`/`tool` 按需通过 `--with-payments waffo|dodo` 启用，`payment-routes.ts` 动态按需加载 Waffo SDK，Dodo 站不安装、不引入 `@waffo/pancake-ts`。

## v0.7.0 既有升级（静态多语言路由、内置三语字典与双向 `hreflang` 门禁）

- **参考 `game-site-starter` 物理目录式多语言路由（`src/lib/i18n.ts`）**：默认语言保留根路径（`/`、`/privacy/`、`/skills/<slug>/`），次语言输出独立物理目录（如 `/zh-CN/`、`/ja/privacy/`、`/zh-CN/rss.xml`）；单语言站保持 0 前缀、0 切换器、0 `hreflang`。
- **内置 `en` / `zh-CN` / `ja` 等键 UI 字典**：Lite 与 Tool 均自带零依赖多语言字典（含 `translationPending` 诚实提示，Client JS 仅读取当前页面 `data-locale` 与 DOM 模板，不重复打包字典）；支持 `site.config.json` `locales` 覆盖和建站参数 `--locales en,zh-CN,ja`。
- **双向对称 `hreflang` 与语言级唯一性门禁（`check-site.mjs`）**：按 `<html lang>` 分桶检测标题/描述重复；多语言 `live` 构建自动校验各语言落地页 `<html lang>`、全页 `hreflang` + `x-default`、双向对称互链及 `sitemap.xml` `xhtml:link`。
- **多语言示例配置**：新增 [examples/directory-i18n.json](../examples/directory-i18n.json)（双语生产目录）与 [examples/tool-i18n.json](../examples/tool-i18n.json)（中英日三语工具站）。

## v0.6.0 既有升级（可选支付套件 + 外链容错 + 本地 HTTP 实测闭环）

- **按需启用支付套件（`templates/payments/`，默认关闭）**：默认 Lite / Tool 保持零支付依赖；仅当明确传 `--with-payments waffo`（默认首选，基于 `@waffo/pancake-ts@0.29.0` RSA-SHA256 验签）或 `--with-payments dodo`（备选，零依赖 Standard Webhooks HMAC-SHA256 验签）时注入。包含四态订单隔离（`simulation` / `sandbox` / `live_self_test` / `live_customer`）、建表 SQL、`.dev.vars.example`、`pnpm waffo:setup --dry-run` 与零网络真签名演练 `pnpm payment:simulate`；`check-site.mjs` 自动扫描前端产物防止支付私钥标识泄漏。
- **外链巡检弹性容错（`check-links.mjs`）**：新增 `--transport=auto|fetch|curl`、重试退避与 `curl` 回退，降低并发访问 GitHub 时的 TLS 闪断误报，将确认 4xx/5xx 死链（`broken`）与网络波动（`error`）分开统计。
- **本地 HTTP 实测套件（`live-scripts.test.mjs`）**：`verify-live.mjs` 支持 `--allow-local-test --origin=...`（默认正式模式仍严格拦截 `localhost`/`http://`），真实起本地 HTTP 服务覆盖 `verify:live`（含 `cf-ray` 检测）与 `submit-indexnow.mjs`（202 JSON 负载与 500 非阻塞告警）。

## v0.5.0 既有升级（三层 GEO 上线前置校验 & IndexNow 完整闭环）

- **机器硬门禁（`check-site.mjs`，零外网）**：新增 `robots.txt` AI 爬虫策略与 IndexNow key 可达性校验、全站 BFS 可达性（**0 孤立页**、点击深度 `> 3` 告警）、全站 `<title>` / `<meta name="description">` 唯一性与长度检查、标题层级与 `<img>` `alt` 检查、无脚本正文最小可读量底线（≥ 120 字符），以及 `WebSite` + `Organization` JSON-LD 品牌实体校验。
- **配置与实体增强**：支持可选 `brand.sameAs`（仅放行真实官方 `https://` 档案）与 `seo.aiCrawlers`（`"allow"` / `"block"`，公开站默认放行）；Lite `404.html` 提供静态分类恢复入口，Tool `404.html` 提供首页与隐私入口。
- **IndexNow 全生命周期闭环**：公开生产站建站时自动生成每站唯一 `public/<32-hex>.txt`（preview/noindex/占位域名站禁止生成并拒绝 `indexnow:init`）；`submit-indexnow.mjs` 支持 `--from-dist` / `--sitemap-file` 离线预演；新增 `pnpm verify:live`（上线后校验 `/`、`/robots.txt`、`/sitemap.xml` 与 `/<key>.txt` 返回 200）；CI 参考流已串联 `build:live → deploy → verify:live → indexnow --dry-run → non-blocking submit`。
- **6 维 `launch-audit` 核查单**：升级为 `responsive -> theme -> seo-geo -> perf -> security -> indexnow-ops`，内置 Cloudflare AI Crawl Control 面板核查提醒与 GSC + Bing Webmaster Tools 登记步骤。

## v0.4.0 既有升级（P0 生产与运营基线）

- **静态 PNG 社交分享图与 PWA 基础图标（修复 SVG OG 图盲区）**：内置 `@resvg/resvg-js` 与构建期 OFL-1.1 静态 TTF 字体（位于 `scripts/og-fonts/`，不进入前端包预算），在建站时与站内 `pnpm brand:assets` 中离线生成 `og-card.png`（1200×630）、`apple-touch-icon.png`（180×180）与 `manifest.webmanifest`；补齐 `og:image:type/width/height/alt`、`theme-color`；`live` 模式拒绝 `.svg` 作为 `og:image`。
- **生成站内置 CI 门禁**：随每个生成站自动下发 `.github/workflows/ci.yml`（push/PR 自动跑 `lint`、`typecheck`、`test`、`security:scan`、`build`、`budget:check`、`deploy:check`），附注释态 Cloudflare 部署与 IndexNow 预演参考。
- **跨多站共享层增量同步（`pnpm sync:plan` / `pnpm sync:site`）**：每个新站的 `starter.json` 自动记录 `managedFiles` SHA-256 基线；母工程修复共享层后可只读审查差异，或安全快进未修改的文件（绝不覆盖冲突与本地改动）。
- **生产安全头与静态死内链校验**：`preview` 与 `live` 均输出全局 `/*` 安全响应头（`asset-headers.ts` 预留 1 条规则预算，总规则 ≤ 100）；`check-site.mjs` 新增全站静态内链、资源路径及同源 `hreflang` 目标存在性扫描。
- **Lite 目录站零后端运营三件套 & 结构化数据**：新增 `pnpm check:links` 死链巡检脚本（支持 `--dry-run` / `--markdown` / `--json`）；支持可选 `directory.submitUrl` / `reportIssueUrl`（仅放行 `https://` / `mailto:`）；自动生成 `/rss.xml` 与 sitemap `lastmod`；补齐 Lite `ItemList`/`BreadcrumbList` 与 Tool `WebApplication` `offers`（`price: "0"`）。

## v0.2.0 / v0.3.0 既有能力（直接复用 A7s Builder v1.8.0）

- **`DESIGN.md` 规范化设计系统 & 离线 OKLCH 编译器**：引入 A7s 原版 6 层 CSS 令牌栈、10 套零紫色纯 MIT 内置预设（`vercel`、`apple`、`claude`、`airbnb`、`supabase`、`wise`、`ibm`、`clickhouse`、`posthog`、`resend`）、10 字体全量自托管 OFL-1.1 WOFF2、82 套 MIT 目录，并新增原创 **`designbookmark`** 单色发丝画廊预设（总计 **83 套 / 11 套离线可用**）。
- **随新站自动下发 `.agents/skills/`**：每个生成站自带 `design-theme`（设计规范手册）、`security-scan`（A7s 原版 410 行零依赖安全扫描 `scan.mjs`）和 `launch-audit`（5 维上线核查清单）。
- **Tool 模板直接复用 A7s Base UI 原语**：引入 `@base-ui/react` 封装的 `Button`、`Badge`、`Card`、`Input`、`Textarea`、`Table` 与 `EmptyState`（Lite 模板继续保持零 React 纯静态 HTML，分类/方法/隐私/404 页 **0 KB JS**）。
- **工程与性能护栏脚本**：复用 `asset-headers.ts`（自动生成 Cloudflare 不可变缓存 `_headers`，preview 自动前置合并 `X-Robots-Tag: noindex, nofollow`）、`dev-ports.mjs`（IPv4/IPv6 双栈端口顺延）、`bundle-budget.mjs`（静态首页闭包 gzip 预算校验）与 `install-source.mjs`（大陆时区自动提示 npmmirror 加速）。
- **轻量克制动效层 (`src/styles/motion.css`，v0.3.0)**：提炼自 `https://designbookmark.com/motion` 的 5 项零依赖 CSS + 极轻 DOM 微交互（滑动分类胶囊、复制图标变形与文字纵滚、`/` 快捷键闪按、按压微缩/开关回弹、统计数值变化微脉冲），严格遵循 `prefers-reduced-motion: reduce` 且已写入 `.agents/skills/design-theme/references/design-craft.md`；不引入第三方物理引擎。
