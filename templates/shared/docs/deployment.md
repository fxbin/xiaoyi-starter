# Cloudflare 预览、生产检查、GEO 门禁、IndexNow 与回滚指南

> 本模板默认只做本地构建与预览。**未经明确授权，不要执行真实部署、域名绑定、线上密钥写入或 IndexNow 正式提交。**

## 1. 本地预览与发布前检查

```sh
# 预览构建（强制 noindex，允许占位域名）
pnpm build
pnpm deploy:check
pnpm preview -- --port 4173

# 正式构建（拒绝占位域名、noindex、SVG OG 图、孤立页、重复标题/描述及误拦 AI 爬虫）
pnpm build:live
pnpm deploy:check:live
```

`dist/`（预览）与 `dist-live/`（正式）严格隔离：
- 两个模式都会输出全局 `/*` 安全响应头（`X-Content-Type-Options: nosniff`、`Referrer-Policy`、`X-Frame-Options: DENY`、`Permissions-Policy`）；`asset-headers.ts` 自动预留 1 条规则预算（总规则 ≤ 100）。
- 预览构建额外写入 `<meta name="robots" content="noindex, nofollow">`、`robots.txt: Disallow: /` 及 `_headers` 中的 `X-Robots-Tag: noindex, nofollow`。
- 正式构建只在 `site.config.json` 满足 `environment: "production"`、`noindex: false`、`allowIndexingInProduction: true`、`site.url` 为真实 `https://` 域名且 `ogImage` 非 `.svg` 时放行，同时校验：
  - 全站 `0` 孤立页（BFS 从 `/` 可达，深度 `> 3` 告警）
  - `<title>` 与 `<meta name="description">` 按语言分桶全站唯一
  - 多语言站（`supportedLocales.length > 1`）各语言落地页 `<html lang>`、全页双向对称 `hreflang` + `x-default` 以及 `sitemap.xml` 的 `xhtml:link`；单语言站禁止输出无效 `hreflang`
  - `index.html` 含有效 `WebSite` + `Organization` JSON-LD 实体
  - 静态 HTML 无脚本正文 ≥ 120 字符、`<img>` 带 `alt`、标题层级检查
  - `robots.txt` 与 `seo.aiCrawlers`（默认 `allow`）一致，且不屏蔽 IndexNow `<key>.txt`
- **多语言静态路由说明**：默认语言保留根路径（`/`），次语言输出物理目录（如 `/zh-CN/`、`/ja/`）；根级基础设施文件（`/<32-hex>.txt`、`robots.txt`、`sitemap.xml`、`llms.txt`、`og-card.png`、`404.html`）始终保持在站点根目录不加语言前缀。
- 修改品牌名、短徽标、简介或主色后，运行 `pnpm brand:assets` 离线重生成 `og-card.png`（1200×630）与 `apple-touch-icon.png`（180×180）。
- 遇到旧路径迁址或 AI 幻觉链接导致 404 时，可在 `public/_redirects` 添加 Cloudflare 301 重定向规则（例如 `/old-path /new-path 301`）。

## 2. 内置 CI 门禁（`.github/workflows/ci.yml`）

每个生成站已内置 GitHub Actions 质检流水线，在 push `main` 与 PR 时自动执行：`pnpm install --frozen-lockfile`、`lint`、`typecheck`、`test`、`security:scan`、`build`、`budget:check`、`deploy:check`。正式部署、`verify:live` 与 IndexNow 推送示例保持注释态，仅在明确授权后启用。

## 3. Cloudflare Workers Static Assets 部署流程（授权后执行）

1. 先核对 `site.config.json` 的生产域名、`contactEmail`、`brand.sameAs`（仅填真实官方 `https://` 档案，留空不输出）、`seo.aiCrawlers`、隐私说明与功能开关。
2. 确认公开生产站存在唯一的 `public/<32-hex>.txt`（使用公开配置建站时已自动生成；也可运行 `pnpm indexnow:init`，预览/noindex 站默认拒绝生成）。不要跨站复用 Key。
3. 执行 `pnpm lint && pnpm typecheck && pnpm test && pnpm build:live && pnpm deploy:check:live`。
4. 部署前离线预演 IndexNow URL 列表：`pnpm seo:indexnow -- --dry-run --from-dist`。
5. 通过 Cloudflare `cf` CLI 或 Dashboard 部署 `dist-live/` 与自定义域名（参考根目录 `cloudflare.config.ts`）。
   - **重要**：登录 Cloudflare 后台检查 **AI Crawl Control / AI 访问控制** 与 Bot 防护规则，避免 WAF 在 `robots.txt` 放行的情况下默认封禁 `GPTBot` / `OAI-SearchBot` / `PerplexityBot` / `ClaudeBot` 或匿名访问 `/<key>.txt`。
   - 独立预览子域（如 `*.workers.dev`）必须使用 `dist/` 预览构建并保留 `X-Robots-Tag: noindex, nofollow`。

## 4. 上线后冒烟校验、IndexNow 与站长平台（仅公开生产站）

1. 执行上线后冒烟校验（支持 `--dry-run` 零外网预演）：
   ```sh
   pnpm verify:live
   ```
   确认 `/`、`/robots.txt`、`/sitemap.xml` 与 `https://<production-host>/<key>.txt` 均返回 `HTTP 200`，响应头无 `noindex`，且 key 响应体严格等于 `<key>`。
2. 先预演核对，再正式提交 IndexNow：
   ```sh
   # 首次上线 / 大改版（全量 sitemap）
   pnpm seo:indexnow -- --dry-run
   pnpm seo:indexnow

   # 日常局部更新（推荐增量）
   pnpm seo:indexnow -- --dry-run --urls=/,/about/
   pnpm seo:indexnow -- --urls=/,/about/
   ```
   包装脚本已设为**非阻塞告警**（失败不阻断发布）；私有站、预览站、`noindex: true` 站自动跳过。
3. 在 **Google Search Console** 与 **Bing Webmaster Tools** 添加规范域名并提交 `/sitemap.xml`（Bing 同时支撑 ChatGPT Search 等 AI 检索底座）。

## 5. 回滚办法

1. **优先快速回滚**：在 Cloudflare Workers Versions / Deployments 中切回上一个已验证的版本号（无需重新构建）。
2. **源码回滚**：基于本地 Git 标签或提交记录检出上一版，重新运行 `pnpm install --frozen-lockfile && pnpm test && pnpm build:live && pnpm deploy:check:live` 后重新发布。
3. **验证回滚**：复查首页、关键子页、404 页、`/robots.txt`、`/sitemap.xml` 与 `/<key>.txt`（如启用 IndexNow）的状态码与内容。

## 将待发布文件与线上版本对应

在独立项目 Git 根目录运行。提交、推送和生产部署各自按授权执行。避免把密钥放入构建目录。没有远端或尚未同步时，仍可执行本地验收与 `pnpm build:live`。

1. `pnpm release:prepare` 要求 Git 工作区干净、可跟踪的源码输入、HEAD 与 origin/main 一致。分支可用 RELEASE_BRANCH 指定。普通站先运行 `verify:local`。带 capabilities.json 的组合站先运行 `verify:capabilities`，其中包括前端基础检查。若生成了嵌套后端，先执行 `pnpm capabilities:install`。检查失败即停止，不生成新的正式构建。通过后再构建正式产物并核对页面。写入首页版本标记和 `dist-live/revision.txt`。源码及产物摘要只保存在 `docs/internal/release.json`。
2. `pnpm release:check` 重读远端，比较 HEAD、源码与正式产物摘要。任一变化都应重新准备。不要在此后重新构建未打标记的产物。保留上一部署、数据库迁移前备份和回退约束。App 需单独核对 Worker、迁移与 DB 绑定，详见生成站 docs/app.md。
3. 明确获准后发布本次核对的构建。`pnpm verify:live` 比对本次构建的标识、线上 revision.txt 及首页 meta。也可显式传 `--revision=<完整提交SHA>`。`--health-only` 只探测健康，不证明版本。`--dry-run` 不发请求。`--allow-local-test` 只能使用 `--origin=http://127.0.0.1:端口`。检查失败先定位，不提交收录。
4. 用独立会话试走主任务，清除虚构样例。确认索引边界和密钥文件。再按原流程预演并提交 IndexNow。只记录响应和公开地址。

仅有旧脚本、未重新生成 package.json 的站点，可直接运行 `node scripts/release.mjs` 和 `node scripts/release.mjs --check`。先核对同步计划和本机验收脚本。自动命令不创建提交、不推送、不修改线上数据库、不部署。
