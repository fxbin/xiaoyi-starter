# 上游来源、裁剪清单与升级指南

## 1. 上游版本对比与选定

- **上游仓库**：`https://github.com/A7s-AI/a7s-builder`
- **此前基线**：`v1.4.1`（commit `ddb68a8481de28420d6924ce92cbcd31a6006758`）
- **本次选定提交**：**`v1.8.0`（commit `88de6702858e4d7497622851ee4fbb059d715b75`，2026-12-24）**
- 新版组合入口支持不含 Commerce 的 A7s 内核。账户模式复用上游会话，关闭结账。支付模式叠加 Worker 入口、授权条件和独立迁移。升级核对见 [组合指南](docs/capabilities.md)。
- **XiaoYi Starter 当前版本**：**`0.17.1`**（`lite` / `wiki` / `tool` 保留自研精简纯静态内核。`app` 复用创作界面，提供本机 SQLite 和 Worker + D1 两种运行入口。`--template saas` 移除自研精简后端，改为通过 `scripts/lib/a7s-saas.mjs` 直接编排锁定版本的官方 **A7s Builder v1.8.0 `modules/commerce`**，仅施加`templates/saas-overlay/` 叠加层，原字节保留 `starter.json` 与 `commerce/migrations/0001..0015`，按上游 `scripts/upgrade.mjs --plan` 逐版核对）

> 本工程属于深度裁剪的派生结构（`mode: "trimmed-core"`），仅保留静态内容/目录站和纯浏览器工具站所需的最小底座。新生成的网站会**实体复制**所需的共享源码与字体文件，绝不依赖本机某份 `a7s-builder` 或 `xiaoyi-starter` 目录。

### v1.8.0 测试适配点

生成器仅在 tests/e2e-commerce/vite.e2e.config.ts 的模拟分支将 runWorkerFirst 设为 false，避免受保护预览的资源路由阻断 Vite。上游升级时复查测试配置。迁移、业务源码和浏览器断言保持原样。

## 2. 实际复用与改编的文件清单（静态模板）

| 上游文件（A7s v1.8.0） | XiaoYi Starter 位置 | 复用方式 |
| --- | --- | --- |
| `LICENSE` | `LICENSE`（并复制入新站） | 保留 A7s AI 版权行，补充 VoltAgent 与衍生声明。静态站同步携带。SaaS 使用上游生成流程 |
| `template/src/assets/fonts/*.woff2`（全部 10 个）+ `LICENSES/*.txt`（全部 8 份） | `templates/shared/src/assets/fonts/` | 原字节复制（未修改字体二进制） |
| `template/src/styles/{tokens,presets,fonts,globals,design-tokens}.css` | `templates/shared/src/styles/` | 原样复制；自定义变量派生统一放在薄桥接文件 `compat.css` |
| `template/src/theme.ts` | `templates/shared/src/lib/theme.ts` | 原样复制 |
| `template/scripts/{design.mjs,design-compiler.mjs,design-catalog.json}` | `templates/shared/scripts/` | 原样复制，`design-catalog.json` 追加原创 MIT 预设 `designbookmark`（总计 83 套 / 11 套离线内置） |
| `template/scripts/design-curated/*`（10 套 MIT `DESIGN.md`） | `templates/shared/scripts/design-curated/` | 原样复制，并新增原创 `designbookmark/DESIGN.md` |
| `template/scripts/asset-headers.ts` | `templates/shared/scripts/asset-headers.ts` | 复用并调整 `maxRules = 99`（预留 1 条给全局 `/*` 安全/noindex 头，确保总规则 ≤ 100） |
| `template/scripts/dev-ports.mjs` | `templates/shared/scripts/dev-ports.mjs` | 原样复制，接入 `preview.mjs` 自动探测 IPv4/IPv6 空闲端口 |
| `template/scripts/bundle-budget.mjs` | `templates/shared/scripts/bundle-budget.mjs` | 精简适配纯静态站首页闭包 gzip 预算校验（零 `cf-bin` 依赖） |
| `scripts/lib/install-source.mjs` | `scripts/lib/install-source.mjs` | 原样复制（大陆时区提示 npmmirror 加速，不改锁文件） |
| `template/.agents/skills/design-theme/` | `templates/shared/.agents/skills/design-theme/` | 适配 SKILL.md 与 references/design-craft.md，补充 designbookmark 与静态站说明 |
| `template/.agents/skills/security-scan/` | `templates/shared/.agents/skills/security-scan/` | 原样复制（含 410 行零依赖 `scan.mjs`） |
| `template/.agents/skills/launch-audit/SKILL.md` | `templates/shared/.agents/skills/launch-audit/SKILL.md` | 按 5 维上线核查清单适配静态 Lite/Tool 命令 |
| `template/src/lib/cn.ts` + `template/src/components/ui/{button,badge,card,input,textarea,table}.tsx` + `patterns/EmptyState.tsx` | `templates/tool/src/` | 原样复制（Tool 模板专用；Lite 保持零 React） |
| `template/src/seo.ts` | `templates/shared/src/lib/seo.ts` | 保留并增强：拦截占位域名、默认静态 PNG OG 图与尺寸/alt、RSS 2.0、多块 JSON-LD、全局安全头、单语言不输出假 `hreflang` |
| `template/biome.json` | `biome.json`、`templates/*/template.biome.json` | 适配目录结构，排除原样复用的上游文件 |
| `scripts/create-impl.mjs` | `scripts/lib/generator.mjs`、`scripts/create-site.mjs` | 借鉴安全创建护栏与 `starter.json` 溯源，重构为配置驱动 + `--design <slug>` 生成器 |
| `template/scripts/first-draft-check.mjs` | `templates/shared/scripts/check-site.mjs` | 借鉴残留与占位符扫描门禁 |
| `template/cloudflare.config.ts` | `templates/shared/cloudflare.config.ts` | 借鉴 `cf` CLI Workers Static Assets 配置模式 |
| IndexNow 提交脚本 `scripts/submit-indexnow.mjs` | `templates/shared/scripts/submit-indexnow-core.mjs` + `submit-indexnow.mjs` | 原样引入并增加预览/私有/`noindex` 自动跳过门禁 |

## 3. 明确裁剪移除的模块（首版/v0.2 均不安装）

- TanStack Start / TanStack Router / TanStack Query / TanStack Table。
- Launch Studio 媒体生成工作台、`template/media/`、Docker / FFmpeg 容器渲染链路。
- `modules/commerce/`（账号、积分账本、订阅、D1 迁移 0001–0015、三通道支付）。
- `modules/marketing/`（8 语言营销外壳、博客 CMS、等候名单）。
- `modules/sandbox/`（Agent 执行沙盒）、MCP 端点、Admin 后台控制台。
- 全部上游赞助商链接、演示二维码、官方统计 ID 与云资源绑定。

## 4. 维护与升级方法

按 [维护手册](docs/maintenance.md) 分别核对母工程、A7s 核心、XiaoYi 叠加层与独立站。每次以正式发布标签和完整提交为准，分支头只作参考。

静态站要按来源清单比较样式、字体、组件和脚本。保留自有 designbookmark 条目、compat.css 与 IndexNow 包装。SaaS 只把可快进的自有脚本、动效和指南放入 managedFiles。A7s 核心与测试适配单独核对。
