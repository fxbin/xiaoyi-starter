# AGENTS.md — XiaoYi Starter（自持建站模板母工程 · v0.9.0）

本工程是面向海外独立开发产品的双轨统一建站生成器：
- **轻量静态三站（`lite` / `wiki` / `tool`）**：留在自研精简内核（0 后端、17–99 KB gzip）。
- **全栈 SaaS 站（`saas`）**：直接编排锁定版本的官方 **A7s Builder v1.8.0**（`88de6702858e4d7497622851ee4fbb059d715b75`，`modules/commerce`）+ 无侵入 XiaoYi 叠加层（`templates/saas-overlay/`），100% 兼容上游 `scripts/upgrade.mjs`。

## 目录结构

- `.agents/skills/xiaoyi-site-launch/SKILL.md`：一句话开新站工作流技能。
- `scripts/create-site.mjs`：命令行建站入口（支持 `--template <lite|wiki|tool|saas>`、`--design`、`--locales`、`--with-payments`、`--a7s-modules`、`--a7s-source`、`--plan`）。
- `scripts/sync-site.mjs`：轻量静态站（`lite`/`wiki`/`tool`）共享层增量同步（自动拦截 `generator: "a7s-builder"` 的 SaaS 站）。
- `scripts/lib/`：配置校验、`a7s-saas.mjs`（A7s v1.8.0 Commerce 编排与缓存）、SVG/PNG 品牌资产生成、技能目录读取、净室生成器与镜像加速提示。
- `scripts/tests/`：母工程自动化测试（含 `--plan` 零写入、非空目录保护、`--design` 编译、`wiki` / `saas` 桥接与本地 HTTP 实测）。
- `templates/shared/`：轻量静态模板共用的 A7s 6 层样式令牌（10 套 MIT 预设 + 原创 `designbookmark`）、`motion.css`、10 套 OFL 字体、`DESIGN.md` 编译器、`.agents/skills/`（`design-theme` / `security-scan` / `launch-audit`）、`asset-headers.ts`、`dev-ports.mjs`、`bundle-budget.mjs`、多语言 `i18n.ts`、SEO/GEO/IndexNow 脚本与部署指南。
- `templates/lite/`：内容与导航目录站模板（静态预渲染，分类/方法/隐私/404 零 JS，零 React）。
- `templates/wiki/`：Markdown 知识库模板（安全编译、`[[slug]]` 双向/反向链接、三栏 TOC、离线搜索、RSS、无 JS 移动导航）。
- `templates/tool/`：纯浏览器工具站模板（React 19 + A7s Base UI 原语组件 + 零 JS 隐私/404 页）。
- `templates/payments/`：供 `lite`/`wiki`/`tool` 按需启用的可选支付套件（Waffo Pancake 默认 / Dodo Payments 备选，四态隔离）。
- `templates/saas-overlay/`：叠加在官方 A7s Builder v1.8.0 Commerce 之上的无侵入补丁（`xiaoyi-geo-check.mjs`、`xiaoyi-verify-live.mjs`、`xiaoyi-indexnow.mjs`、`xiaoyi-saas-guide.md`）。
- `examples/`：可直接复制修改的站点配置示例（`directory*.json`、`wiki*.json`、`text-tool*.json`、`tool-*.json`、`saas-app*.json`）。
- `docs/`：`saas-expansion.md`、`new-site-intake.md`、`verification/`（浏览器双视口验收截图）。

## 硬性规则

1. 只写入明确指定的目标目录。保留参考项目和原始资料。
2. **禁止在母工程内部生成测试站或缓存 A7s**：实测生成站放到母工程外专用目录；A7s 缓存固定位于 `~/.cache/xiaoyi-starter/`。
3. **默认关闭重型能力（静态三站）**：`lite`/`wiki`/`tool` 的登录、支付、AI、广告、第三方统计默认全部关闭；收款仅在明确立项时按 Waffo Pancake 首选、Dodo Payments 备选单独接入。
4. **SaaS 升级兼容底线**：绝不修改 A7s `starter.json` 与 `commerce/migrations/0001..0015`。
5. **诚实与隐私**：不编造作者、外链、评分或使用数字；未实测技能保持 `tested: false`；纯前端工具输入不上传、不写日志、不进统计事件。
6. **环境要求**：Node.js >= 24.0.0，pnpm >= 10。
7. **不擅自操作云端**：未经明确授权，不连接真实支付、不部署 Cloudflare、不向 IndexNow 正式提交。
8. **内部文档不入 Git**：内部调研类与运营复盘类文档统一放在 `docs/internal/`（已加入 `.gitignore`，不提交进 Git、不复制进新站、不进入构建产物）。

## 常用验证命令

```sh
pnpm test
pnpm lint
pnpm create:site --template lite --config examples/directory.json --target ../xiaoyi-starter-verify/demo-directory --plan
pnpm create:site --template wiki --config examples/wiki.json --target ../xiaoyi-starter-verify/demo-wiki --plan
pnpm create:site --template tool --config examples/text-tool.json --target ../xiaoyi-starter-verify/demo-tool --plan
pnpm create:site --template saas --config examples/saas-app.json --target ../xiaoyi-starter-verify/demo-saas --plan
```
