# Cloudflare 预览、生产检查、IndexNow 与回滚指南

> 本模板默认只做本地构建与预览。**未经明确授权，不要执行真实部署、域名绑定、线上密钥写入或 IndexNow 正式提交。**

## 1. 本地预览与发布前检查

```sh
# 预览构建（强制 noindex，允许占位域名）
pnpm build
pnpm deploy:check
pnpm preview -- --port 4173

# 正式构建（拒绝占位域名、拒绝 noindex、核验 IndexNow key 文件）
pnpm build:live
pnpm deploy:check:live
```

`dist/`（预览）与 `dist-live/`（正式）严格隔离：
- 两个模式都会输出全局 `/*` 安全响应头（`X-Content-Type-Options: nosniff`、`Referrer-Policy`、`X-Frame-Options: DENY`、`Permissions-Policy`）；`asset-headers.ts` 自动预留 1 条规则预算（总规则 ≤ 100）。
- 预览构建额外写入 `<meta name="robots" content="noindex, nofollow">`、`robots.txt: Disallow: /` 及 `_headers` 中的 `X-Robots-Tag: noindex, nofollow`。
- 正式构建只在 `site.config.json` 中满足 `environment: "production"`、`noindex: false`、`allowIndexingInProduction: true`、`site.url` 为真实 `https://` 域名且 `ogImage` 非 `.svg` 时才放行，同时禁止 `_headers` 出现 `X-Robots-Tag: noindex`。
- 若站点修改了品牌名、短徽标、简介或主色，先运行 `pnpm brand:assets` 离线重生成 `og-card.png`（1200×630）与 `apple-touch-icon.png`（180×180）。
- 如需配置自定义重定向（如旧路径迁址），可在 `public/_redirects` 添加 Cloudflare 重定向规则。

## 2. 内置 CI 门禁（`.github/workflows/ci.yml`）

每个生成站已内置 GitHub Actions 质检流水线，在 push `main` 与 PR 时自动执行：`pnpm install --frozen-lockfile`、`lint`、`typecheck`、`test`、`security:scan`、`build`、`budget:check`、`deploy:check`。正式部署与 IndexNow 推送示例保持注释态，仅在明确授权后手动启用。

## 3. Cloudflare Workers Static Assets 部署流程（授权后执行）

1. 先核对 `site.config.json` 的生产域名、`contactEmail`、隐私说明与功能开关。
2. 如允许搜索引擎收录且使用 IndexNow，执行 `pnpm indexnow:init` 为本站生成唯一的 `public/<32-hex>.txt` 验证文件（不要跨站复用）。
3. 执行 `pnpm lint && pnpm typecheck && pnpm test && pnpm build:live && pnpm deploy:check:live`。
4. 通过 Cloudflare `cf` CLI 或 Dashboard 绑定 `dist-live/` 与自定义域名（参考根目录 `cloudflare.config.ts`）。注意：
   - 本模板不依赖 D1、R2、KV 或任何服务端密钥。
   - 若使用独立预览子域（如 `*.workers.dev`），必须使用 `dist/` 预览构建并保留 `X-Robots-Tag: noindex, nofollow`。

## 4. IndexNow 校验与推送（仅公开生产站）

1. 先确认生产健康检查通过，且 `https://<production-host>/<key>.txt` 返回 `HTTP 200`、响应体严格等于 `<key>`。
2. 先执行预演核对 URL 列表与 key 文件（不发送 POST）：
   ```sh
   pnpm seo:indexnow -- --dry-run
   # 局部更新推荐增量：
   pnpm seo:indexnow -- --dry-run --urls=/,/about/
   ```
3. 核对无误后再去掉 `--dry-run` 提交。包装脚本已设置为**非阻塞告警**（失败不阻断发布）；私有站、预览站、`noindex: true` 站会自动跳过。

## 5. 回滚办法

1. **优先快速回滚**：在 Cloudflare Workers Versions / Deployments 中切回上一个已验证的版本号（无需重新构建）。
2. **源码回滚**：基于本地 Git 标签或提交记录检出上一版，重新运行 `pnpm install --frozen-lockfile && pnpm test && pnpm build:live && pnpm deploy:check:live` 后重新发布。
3. **验证回滚**：复查首页、关键子页、404 页、`/robots.txt` 与 `/sitemap.xml` 状态码与内容是否恢复一致。
