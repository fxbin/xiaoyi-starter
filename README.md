# XiaoYi Starter (`v0.3.0`)

我自持源码的海外独立开发建站模板工程，基于 **A7s Builder v1.8.0**（commit `88de6702858e4d7497622851ee4fbb059d715b75`）深度裁剪并整合其成熟设计规范体系。

> 上游版本对比、逐文件复用与升级方法见 [UPSTREAM.md](UPSTREAM.md)。
> 账号、订阅、积分、D1/R2 等未来扩展方案见 [docs/saas-expansion.md](docs/saas-expansion.md)。
> 给后续 AI 的立项需求表见 [docs/new-site-intake.md](docs/new-site-intake.md)。

## 1. v0.2.0 核心升级（直接复用 A7s Builder v1.8.0，避免重复开发）

- **`DESIGN.md` 规范化设计系统 & 离线 OKLCH 编译器**：引入 A7s 原版 6 层 CSS 令牌栈、10 套零紫色纯 MIT 内置预设（`vercel`、`apple`、`claude`、`airbnb`、`supabase`、`wise`、`ibm`、`clickhouse`、`posthog`、`resend`）、10 字体全量自托管 OFL-1.1 WOFF2、82 套 MIT 目录，并新增原创 **`designbookmark`** 单色发丝画廊预设（总计 **83 套 / 11 套离线可用**）。
- **随新站自动下发 `.agents/skills/`**：每个生成站自带 `design-theme`（设计规范手册）、`security-scan`（A7s 原版 410 行零依赖安全扫描 `scan.mjs`）和 `launch-audit`（5 维上线核查清单）。
- **Tool 模板直接复用 A7s Base UI 原语**：引入 `@base-ui/react` 封装的 `Button`、`Badge`、`Card`、`Input`、`Textarea`、`Table` 与 `EmptyState`（Lite 模板继续保持零 React 纯静态 HTML，分类/方法/隐私/404 页 **0 KB JS**）。
- **工程与性能护栏脚本**：复用 `asset-headers.ts`（自动生成 Cloudflare 不可变缓存 `_headers`，preview 自动前置合并 `X-Robots-Tag: noindex, nofollow`）、`dev-ports.mjs`（IPv4/IPv6 双栈端口顺延）、`bundle-budget.mjs`（静态首页闭包 gzip 预算校验）与 `install-source.mjs`（大陆时区自动提示 npmmirror 加速）。
- **轻量克制动效层 (`src/styles/motion.css`，v0.3.0)**：提炼自 `https://designbookmark.com/motion` 的 5 项零依赖 CSS + 极轻 DOM 微交互（滑动分类胶囊、复制图标变形与文字纵滚、`/` 快捷键闪按、按压微缩/开关回弹、统计数值变化微脉冲），严格遵循 `prefers-reduced-motion: reduce` 且已写入 `.agents/skills/design-theme/references/design-craft.md`；不引入第三方物理引擎。

## 2. 两种可用模板

| 模板 | 适用场景 | 打包与交互策略 | 示例配置 |
| --- | --- | --- | --- |
| **`lite`** | 内容站、导航站、资源目录站 | 静态预渲染全部 HTML；分类/方法/隐私/404 **0 KB JS**；首页与详情页仅加载极轻原生 TS | [examples/directory.json](examples/directory.json)（`designbookmark`） |
| **`tool`** | 浏览器端小工具（输入 → 实时处理 → Diff → 复制/下载） | 静态预渲染首屏壳与 5 行示例表；`/privacy/` 与 `/404.html` **0 KB JS**；交互工作台复用 A7s Base UI 原语 + React 19 | [examples/text-tool.json](examples/text-tool.json)（`vercel`） |

## 3. 从零创建下一站的最短命令

> 运行环境：**Node.js >= 24.0.0**、**pnpm >= 10**（已实测 Node v24.15.0 + pnpm 11.17.0）。

```sh
# 1) 计划模式预演（零写入、不创建目标目录，同时校验 DESIGN.md 编译）
pnpm create:site --template lite --config examples/directory.json --design designbookmark --target ../xiaoyi-starter-verify/demo-directory --plan

# 2) 生成 Lite 目录站（默认使用内置示例）
pnpm create:site --template lite --config examples/directory.json --design designbookmark --target ../xiaoyi-starter-verify/demo-directory

# 3) 生成 Tool 浏览器工具站（也可加 --design apple / ibm / claude 等一键换肤）
pnpm create:site --template tool --config examples/text-tool.json --target ../xiaoyi-starter-verify/demo-tool

# 4) 进入任意生成站独立运行全套检查与本地预览
cd ../xiaoyi-starter-verify/demo-directory
pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm security:scan && pnpm build && pnpm budget:check && pnpm deploy:check
pnpm preview -- --port 4181
```

## 4. 站点内常用规范命令

每个生成的独立站都自带以下脚本：

- `pnpm design:use -- --list --curated`：查看 11 套离线纯 MIT 预设（含 `designbookmark`）
- `pnpm design:use -- <slug> --offline`：切换并离线编译新的 `DESIGN.md` + `src/styles/design-tokens.css`
- `pnpm design:compile`：修改根目录 `DESIGN.md` 后重新编译语义令牌并输出对比度审计
- `pnpm security:scan`：运行 A7s 确定性安全与密钥扫描
- `pnpm budget:check`：校验客户端首页静态闭包 gzip 体积预算（Lite 默认 35 KB，Tool 默认 140 KB）
- `pnpm build:live && pnpm deploy:check:live`：正式构建（拒绝占位域名、`noindex: true` 与未清理占位词）
- `pnpm indexnow:init` / `pnpm seo:indexnow -- --dry-run`：按站生成独立 Key 与预演（preview/noindex 自动跳过）

## 5. 修改品牌与业务的位置

- 品牌名、短徽标、强调色、域名、主题预设/设计 slug、SEO 描述、隐私文案与开关：`site.config.json`
- 视觉设计规范源文件：`DESIGN.md` → 编译产物 `src/styles/design-tokens.css`
- 公共派生令牌桥接：`src/styles/compat.css`
- Lite 数据与页面：`src/data/items.json`（规范见 `docs/data-schema.md`）、`src/render/pages.ts`
- Tool 核心逻辑与交互：`src/lib/text-cleaner.ts`、`src/components/TextCleanerApp.tsx`

## 6. 母工程自检

```sh
# 在仓库根目录执行
pnpm lint && pnpm test
```
