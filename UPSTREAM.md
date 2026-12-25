# 上游来源、裁剪清单与升级指南

## 1. 上游版本对比与选定

- **上游仓库**：`https://github.com/A7s-AI/a7s-builder`
- **此前基线**：`v1.4.1`（commit `ddb68a8481de28420d6924ce92cbcd31a6006758`）
- **本次选定提交**：**`v1.8.0`（commit `88de6702858e4d7497622851ee4fbb059d715b75`，2026-12-24）**
- **差距摘要**：`v1.8.0` 相对 `v1.4.1` 领先 14 个提交（`v1.4.2` → `v1.8.0`），核心改进包括：
  1. `scripts/first-draft-check.mjs`：发布前残留与占位符扫描门禁（`first-draft:check`）。
  2. `--plan` 确定性预览输出：计划模式零写入且避免随机名称干扰。
  3. 升级版 `template/src/seo.ts`：统一生成 meta / canonical / robots.txt / sitemap.xml / llms.txt。
  4. 更清晰的 10 套零紫色 OKLCH Design Tokens 与 `template/src/styles/globals.css` 无障碍与减弱动效基础层。
  5. `scripts/create-impl.mjs`：更严谨的非空目录检查、符号链接防御与 `starter.json` 版本来源元数据。

> 本工程**深度裁剪**了 A7s Builder 核心（`mode: "trimmed-core"`），仅保留静态内容/目录站和纯浏览器工具站所需的最小底座。新生成的网站会**实体复制**所需的共享源码与字体文件，绝不依赖本机某份 `a7s-builder` 或 `xiaoyi-starter` 目录。

## 2. 实际复用与改编的文件清单

| 上游文件（A7s v1.8.0） | XiaoYi Starter 位置 | 复用方式 |
| --- | --- | --- |
| `LICENSE` | `LICENSE`（并复制入新站） | 原样保留 A7s AI MIT 版权声明，补充衍生声明 |
| `THIRD_PARTY_NOTICES.md` | `THIRD_PARTY_NOTICES.md` | 精简保留本工程实际用到的字体与依赖归属 |
| `template/src/assets/fonts/{inter,geist,geist-mono,newsreader,newsreader-italic}-latin.woff2` + 对应 `LICENSES/*.txt` | `templates/shared/src/assets/fonts/` | 原字节复制（未修改字体二进制） |
| `template/src/styles/tokens.css` | `templates/shared/src/styles/tokens.css` | 保留 OKLCH 语义色板、`--a7s-*` 兼容别名与零紫色体系，新增 `vercel` / `claude` / `slate` 预设开关 |
| `template/src/styles/fonts.css` | `templates/shared/src/styles/fonts.css` | 仅保留实际打包的 5 个 WOFF2 `@font-face` 声明 |
| `template/src/styles/globals.css` | `templates/shared/src/styles/globals.css` | 保留基础层、`:focus-visible`、`prefers-reduced-motion`、CJK 排版修正 |
| `template/src/seo.ts` | `templates/shared/src/lib/seo.ts` | 保留并增强：新增占位域名拦截、单语言站点不输出虚假 hreflang 与多余 disallow、安全 JSON-LD 渲染 |
| `template/biome.json` | `biome.json`（及新站 `biome.json`） | 适配目录结构，保留严格 a11y / security / noExplicitAny / node 协议检查 |
| `scripts/create-impl.mjs` | `scripts/lib/generator.mjs`、`scripts/create-site.mjs` | 借鉴 Node 24 守卫、非空目录拒绝、符号链接防御、`--plan` 零写入、独占创建（`wx`）、`starter.json` 溯源元数据；重写为配置驱动的双模板生成器 |
| `template/scripts/first-draft-check.mjs` | `templates/shared/scripts/check-site.mjs` | 借鉴残留与占位符扫描门禁，精简并强化 preview/live 分离校验 |
| `template/cloudflare.config.ts` | `templates/shared/cloudflare.config.ts` | 借鉴 `cf` CLI Workers Static Assets 配置模式，移除 D1/R2/Media/Commerce/Turnstile 绑定 |
| 全局 `indexnow` skill `scripts/submit-indexnow.mjs` | `templates/shared/scripts/submit-indexnow.mjs` | 完整引入并增加 `site.config.json` 的预览/私有/`noindex` 自动跳过门禁 |

## 3. 明确裁剪移除的模块（首版不安装）

- TanStack Start / TanStack Router / TanStack Query / TanStack Table（Lite 用零框架静态 HTML + 极轻原生 TS 筛选；Tool 用 Vite + React 单页工作台 + 静态预渲染壳）。
- Launch Studio 媒体生成工作台、`template/media/`、Docker / FFmpeg 容器渲染链路。
- `modules/commerce/`（账号、积分账本、订阅、D1 迁移 0001–0015、三通道支付）。
- `modules/marketing/`（8 语言营销外壳、博客 CMS、等候名单）。
- `modules/sandbox/`（Agent 执行沙盒）、MCP 端点、Admin 后台控制台。
- 未使用的 5 个额外字体文件（`ibm-plex-*`、`jetbrains-mono`、`plus-jakarta`），控制新站包体积。
- 全部上游赞助商链接、演示二维码、官方统计 ID 与云资源绑定。

## 4. 维护与升级方法

由于本工程属于深度裁剪的派生结构（`mode: "trimmed-core"`），**不要**直接对新站或本工程运行上游 `a7s-builder/scripts/upgrade.mjs`。建议按以下可控流程升级：

1. **关注上游变更**：定期查看 `https://github.com/A7s-AI/a7s-builder/compare/88de6702858e4d7497622851ee4fbb059d715b75...main` 或 `CHANGELOG.md`。
2. **仅按需合入单个改动**：针对 `template/src/seo.ts`、`template/src/styles/tokens.css`、`template/src/styles/globals.css`、`template/biome.json`、`template/src/assets/fonts/` 等共享文件逐个 diff 审阅后合入 `templates/shared/`。
3. **同步新版本元数据**：合入完成后，更新 `scripts/lib/constants.mjs` 中的 `UPSTREAM_A7S`（`tag` 与 `commit`）和本文件，同时递增母工程 `package.json` 版本号。
4. **验证母工程与示例生成站**：在母工程外新建临时目录生成 Lite 与 Tool，跑完 `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm deploy:check`。
5. **已生成站点的升级原则**：已创建的独立网站按自身 `starter.json` 记载的 `upstream.commit` 与 `xiaoyiStarterVersion` 按需手动同步个别修复，绝不强制批量覆盖已有业务代码。
6. **何时切回标准 A7s Builder**：当某个具体项目需要登录、订阅、积分账本、D1/R2 或异步任务时，阅读 [docs/saas-expansion.md](docs/saas-expansion.md)，使用标准 A7s Builder 新建独立仓库迁移业务，不要硬塞进 Lite/Tool 静态模板。
