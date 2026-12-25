# XiaoYi Starter

我自持源码的海外独立开发建站模板工程，基于 **A7s Builder v1.8.0**（commit `88de6702858e4d7497622851ee4fbb059d715b75`）深度裁剪重构。

以后只需要告诉 AI「为谁解决什么问题，用户要得到什么结果」（配套 [新站需求表](docs/new-site-intake.md)），就能从同一个 CLI 入口生成一个**完全独立、可单独安装/构建/测试/上线、不含上游密钥与历史记录**的新网站。

> 详细上游版本对比、复用清单、裁剪清单与升级方法见 [UPSTREAM.md](UPSTREAM.md)。
> 账号、订阅、积分、D1/R2 等未来扩展方案见 [docs/saas-expansion.md](docs/saas-expansion.md)。

## 1. 上游选型与取舍摘要

- **基线 vs 选定版本**：此前 早期项目 使用 A7s Builder `v1.4.1`（`ddb68a84...`）；本次核对后选定最新稳定版 **`v1.8.0`（`88de6702...`）**，领先 14 个提交，带来更完整的发布前残留校验理念、确定性 `--plan` 输出、升级版 `seo.ts` 与 OKLCH 语义令牌。
- **保留复用**：MIT 许可与归属体系、5 个自托管 SIL OFL-1.1 WOFF2 字体（`Inter`、`Geist`、`Geist Mono`、`Newsreader` 正体/斜体 + 原始许可文本）、OKLCH 设计令牌与 `--a7s-*` 兼容别名、`seo.ts`（增强：单语言不输出假 `hreflang`、拦截占位域名）、`biome.json` 严格检查、安全生成护栏（非空目录保护、符号链接防御、`--plan` 零写入、`starter.json` 溯源）、Cloudflare Workers Static Assets 配置模式及全局 `indexnow` skill 脚本。
- **深度裁剪**：移除 TanStack Start/Router/Query/Table、Launch Studio 媒体与 Docker 渲染、Commerce 账号支付积分模块、Marketing 8 语言外壳、Sandbox 与 Admin 控制台。
- **视觉语言**：参考 `https://designbookmark.com/inspirations` 的克制高质感设计（单色高对比 chrome、1px 发丝边框、14px 圆角卡片、胶囊筛选条、等宽元数据与计数、零紫色、清晰键盘焦点、移动端 >= 44px 触控空间）。

## 2. 两种可用模板

| 模板 | 适用场景 | 交互与打包策略 | 示例配置 |
| --- | --- | --- | --- |
| **`lite`** | 内容站、导航站、资源目录站 | 静态预渲染全部 HTML（首页、分类页、独立详情页、方法页、隐私页、404）；分类/方法/隐私/404 **0 KB JS**；首页与详情页仅加载极轻原生 TS | [examples/directory.json](examples/directory.json) |
| **`tool`** | 浏览器端小工具（输入 → 实时处理 → Diff → 复制/下载） | 静态预渲染首屏说明与 5 行示例表（无 JS 可读）；`/privacy/` 与 `/404.html` **0 KB JS**；交互工作台使用 React 19，文本永不上传 | [examples/text-tool.json](examples/text-tool.json) |

## 3. 从零创建下一站的最短命令

> 运行环境要求：**Node.js >= 24.0.0**、**pnpm >= 10**（已实测 Node v24.15.0 + pnpm 11.17.0）。

```sh
# 1) 计划模式预演（零写入、不创建目标目录）
pnpm create:site --template lite --config examples/directory.json --target ../xiaoyi-starter-verify/demo-directory --plan

# 2) 生成 Lite 目录站（默认使用内置示例）
pnpm create:site --template lite --config examples/directory.json --target ../xiaoyi-starter-verify/demo-directory

#    也可以强制使用内置 6 条自制示例：
pnpm create:site --template lite --config examples/directory.json --target ../my-sample-dir --sample-only

# 3) 生成 Tool 浏览器工具站
pnpm create:site --template tool --config examples/text-tool.json --target ../xiaoyi-starter-verify/demo-tool

# 4) 进入任意生成站独立安装、检查、构建与本地预览
cd ../xiaoyi-starter-verify/demo-directory
pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm deploy:check
pnpm preview -- --port 4173
```

## 4. 修改品牌与业务的位置

切换到新品牌**不需要全仓查找替换**，按以下位置修改即可：

| 修改内容 | 文件位置（新站根目录内） |
| --- | --- |
| 品牌名、短徽标、强调色、域名、主题预设、SEO 描述、隐私文案、功能开关 | `site.config.json` |
| 品牌图标与社交分享图（重新生成时自动随品牌重绘） | `public/favicon.svg`、`public/og-card.svg` |
| 颜色与字体令牌（`vercel` / `claude` / `slate` 及暗色支持） | `src/styles/tokens.css` |
| Lite 目录条目数据与来源状态（字段说明见 `docs/data-schema.md`） | `src/data/items.json` |
| Lite 页面模板与结构 | `src/render/pages.ts`、`src/render/layout.ts` |
| Tool 文本整理核心逻辑 | `src/lib/text-cleaner.ts` |
| Tool 界面与交互（复制降级、UTF-8 下载、差异表） | `src/components/TextCleanerApp.tsx` |
| 本地事件接口与测试流量隔离规则 | `src/lib/analytics.ts` |
| Cloudflare 静态部署、IndexNow 与回滚说明 | `docs/deployment.md`、`cloudflare.config.ts` |

## 5. 公共质量与安全护栏

- **预览 / 正式严格分离**：`pnpm build` 产物 `dist/` 默认 `noindex, nofollow`（含 `robots.txt: Disallow: /` 及 `_headers: X-Robots-Tag`）；`pnpm build:live` 产物 `dist-live/` 拒绝占位域名（如 `*.example`、`example.com`、`localhost`）、拒绝 `noindex: true`、拒绝未清理模板占位词，并在启用 IndexNow 时强校验 `public/<32-hex>.txt`。
- **隐私与事件隔离**：登录、支付、AI、广告、第三方统计默认全部关闭；本地事件 `window.__XIAOYI_ANALYTICS__` 区分 `directory_view` / `source_click`（Lite）与 `tool_processed` / `copy_succeeded` / `download_initiated`（Tool），自动拦截 `text`/`content`/`input`/`output`/`clipboard` 等敏感键，并将本地/预览/WebDriver 流量标记为 `isTestTraffic: true`。
- **IndexNow 门禁**：`pnpm indexnow:init` 按站生成独立 32 位十六进制 Key；`pnpm seo:indexnow -- --dry-run` 在私有站、预览站、`noindex` 站自动跳过，正式提交失败仅告警不阻断发布。

## 6. 母工程自检与上游升级

```sh
# 在 xiaoyi-starter 根目录运行
pnpm test     # 运行生成器自动化测试（--plan 零写入、非空保护、数据解析、净室检查等）
pnpm lint     # 运行 Biome 静态检查
```

上游升级步骤见 [UPSTREAM.md §4](UPSTREAM.md#4-维护与升级方法)。本工程属于深度裁剪派生，不要直接对生成站运行上游 `upgrade.mjs`。
