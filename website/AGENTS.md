# website/ — XiaoYi Starter 官网
> L2 | Parent: ../AGENTS.md

[PROTOCOL]: Update this header on change, then check AGENTS.md

本项目是独立的 **Lite 内容/目录站**，由 `xiaoyi-starter` 基于 A7s Builder v1.8.0（`88de6702858e4d7497622851ee4fbb059d715b75`）深度裁剪生成。

- 界面改动先读 [设计规范](docs/ui-system.md)，按站型查 [任务示例](docs/ui-patterns.json)。

- 集中配置：`site.config.json`（修改品牌、域名、主题、SEO、开关优先改这里）。
- 预览与生产隔离：`pnpm build` 输出 `dist/`（强制 `noindex`）；`pnpm build:live` 输出 `dist-live/` 并拒绝占位域名。
- 登录、支付、AI、广告和第三方统计默认关闭。用户文本不上传、不写日志、不进统计事件。
- 内部文档隔离：内部调研与运营复盘文档请放在 `docs/internal/`（已加入 `.gitignore`，不提交进 Git，不进入构建产物）。
- 验证门禁：改动后执行 `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm deploy:check`。
- 云端操作边界：未经授权不得部署、绑域名、连接真实支付或提交 IndexNow。

## 官网结构

官网使用 Lite v0.14.0。生产域名为 xiaoyi-starter.vercel.app。
Vercel 从 website/ 构建，只公开 release/public/。vercel.json 声明路径和响应头。生产使用 main，其他环境只生成 noindex 预览。

- .agents/skills/design-theme/ 保留原模板的设计参考。Tailwind 会从该文档提取工具类。
- starter.json 记录生成来源和初始文件摘要，保留真实生成版本。
- package.json 的 version 指定展示版本。pnpm-lock.yaml 独立锁定官网依赖。安全检查复用上级 templates/shared 中的扫描器。
- vite.config.ts 和 tsconfig.json 配置构建及类型检查。
- README.md 说明本机运行和官网定制边界。LICENSE 保留 MIT 声明。
- biome.json 限定静态检查范围。.gitignore 排除本地文件。
- cloudflare.config.ts 保留上游静态托管示例，官网使用 Vercel。
- src/ 渲染八语模板、专题、配置下载和六种本地交互。
- scripts/ 构建、检查与回环预览。额外验收见 check-demos.mjs。
- tests/ 校验生成契约、八语路由和 SEO 元数据。
- docs/ 部署、数据格式和界面说明。内部证据不进产物。
- src/styles/ 语言面板跟随页头，选中项跟随主按钮，勾选标记跟随品牌色。
- public/ 包含下载样例、品牌资源和独立的 IndexNow 验证文件。禁止保存内部文档。
- 首页另链接本版邀请函与图片工具的配置。两者不在六份站内演示中。
- layers.svg 首页展示 JSON、生成器和站点的分层关系。
- resources.json 同时驱动目录演示与 --data 示例。
- directory.json 目录站示例。wiki.json Markdown 示例。
- wiki-game.json 配方示例。wiki-farm.json 日历示例。
- tool-i18n.json 多语言工具示例。saas-app.json 本地报价示例。
- 以上六份配置须与 v0.17.0 对应文件逐字节相同。
- favicon.svg、og-card.svg、og-card.png、apple-touch-icon.png 和 manifest.webmanifest 由品牌脚本生成。
