# AGENTS.md — XiaoYi Starter（自持建站模板母工程 · v0.17.0）

本工程是面向海外独立开发产品的统一建站生成器：
- **轻量静态三站（`lite` / `wiki` / `tool`）**：留在自研精简内核（基础站无后端，首页静态依赖预算为 35 或 140 KiB gzip）。
- **匿名轻量应用（`app`）**：分享时写库。独立角色和撤销。与图片工具共用创作页。
- **全栈 SaaS 站（`saas`）**：旧入口默认编排锁定版本的官方 **A7s Builder v1.8.0**（`88de6702858e4d7497622851ee4fbb059d715b75`，`modules/commerce`）+ XiaoYi 叠加层（`templates/saas-overlay/`），逐版核对上游 `scripts/upgrade.mjs --plan`。

## 贡献与安全

- CONTRIBUTING.md 说明本地检查与合并请求范围。
- SECURITY.md 定义私下报告与生成站更新步骤。
- .github/workflows/ci.yml 只读检查变更和静态构建。
- Vercel 按 main 构建 website/。website-indexnow.yml 核对线上提交后推送收录。
- .gitleaks.toml 仅豁免已核实的固定样例和校验值。
- LICENSE 与静态模板中的同名文件须一致。
- THIRD_PARTY_NOTICES.md 与 UPSTREAM.md 记录许可和来源。

## 文档入口

- README.md 为英文入口。另有 zh-CN、ja、ko、de、es、fr 和 pt-BR 七种译本。
- 八版共用 examples/tool-eight.json 和相同的命令。在线演示和入门教程按官网语言链接。
- 首页保留状态徽章。用可操作的在线示例代替界面截图。详细技术指南以中文为主。

## v0.17.0 能力组合

- [组合设计](docs/capabilities.md)说明 preset 和 capabilities。旧 template 沿用原路径。
- scripts/lib/capabilities.mjs 统一声明八项能力与五个默认预设。scripts/lib/assemble.mjs 装配通用接口与验证命令。
- templates/capabilities/ 保留通用实现。站主定义业务、商品和受保护交付。通用服务不内置真实产品数据。
- 先 --plan 核对 composition。新站查看 capabilities.json 并运行 pnpm verify:capabilities。SaaS 显式关闭购买且不需要账户时可用无 Commerce 的上游内核。

## v0.16.0 创作与交付

- `templates/studio/` 共用站主页面，`templates/tool-image/` 与 `templates/app/` 提供不同任务。详见 [操作指南](docs/studio.md)。
- 原文本工具保留万行验收。创作页用站内 tests/primary.mjs 定义主任务。只运行可信工程。
- `sites:adopt`、`sites:promote`、`sites:archive` 只维护本机登记。默认预演。外部工程不调用同步写入。
- `release:prepare` 和 `release:check` 只核对远端、生成和验证正式产物。推送、发布和数据库操作需独立授权。

## v0.15.0 建站基础

- 三类静态站按配置生成八语界面。示例见 examples/*-eight.json。
- Lite 导入 examples/curated-data.json 可验证专题和译文。
- [运营台](docs/directory-studio.md)只在母工程本机启动。
- 草稿写入目标站 docs/internal。批准才改站点数据。
- 发布、投稿渠道和 AI 由运营者分别启用。

- 优先通用配置。行业样例只在明确需要时启用。
- 新静态站执行 pnpm verify:local。SaaS 保留官方流程。
- ux-evidence.mjs 统一生成基线、预览指纹与任务核验。
- 计时区分公共、站型、行业、站内四种改动。
- 升级演练逐路径比较 overlayPaths，保留人工合并清单。

## 设计和交互

- scripts/ui.mjs 查询设计目录和评分。
- templates/shared/docs/ui-system.md 定义任务与控件约束。
- docs/ui-review.md 定义六方向复验和模型题库。
- 生成新站时在三个助手入口写入设计导航。
- 已有站点的入口和自定义产品页不自动覆盖。

## 上游与站点维护

- [维护手册](docs/maintenance.md) 说明升级、登记和回滚。
- scripts/maintain.mjs 统一调度维护命令。
- 新站先 sites:start，实测任务后 sites:ready。
- 正式汇总用 sites:feedback。缺失指标留空。
- 版本演练只在临时目录建本地 D1。
- SaaS 扩展使用 overlay:plan 与 overlay:sync。
- 周报仅写 docs/internal/maintenance/，不更新版本锁。

## 子目录入口

- [脚本地图](scripts/AGENTS.md) 连接建站、同步、依赖锁与测试。
- [模板地图](templates/AGENTS.md) 区分项目文档和下发文件。
- 新站须通过冻结安装。静态依赖变动需更新 scripts/locks/。
- 预览站开启 A7s testProtection，禁止公开索引。
- 仅对 Commerce mock 测试配置调整 Vite 资源路由。
- SaaS 预演不建缓存。无缓存时仅核对叠加清单。

## 目录结构

- [website/](website/AGENTS.md) 是基于 Lite v0.14.0 定制的官网。只在此目录维护官网，独立安装和构建。生成器不复制官网，测试站仍须建在仓库外。

- `.agents/skills/xiaoyi-site-launch/SKILL.md`：一句话开新站工作流技能。
- `scripts/create-site.mjs`：命令行建站入口（支持 `--preset`、`--template <lite|wiki|tool|app|saas>`、`--design`、`--locales`、`--with-payments`、`--a7s-modules`、`--a7s-source`、`--plan`）。
- `scripts/sync-site.mjs`：轻量静态站（`lite`/`wiki`/`tool`）共享层增量同步（自动拦截 `generator: "a7s-builder"` 的 SaaS 站）。
- `scripts/lib/`：配置校验、`a7s-saas.mjs`（A7s v1.8.0 Commerce 编排与缓存）、SVG/PNG 品牌资产生成、技能目录读取、净室生成器与镜像加速提示。
- `scripts/tests/`：母工程自动化测试（含 `--plan` 零写入、非空目录保护、`--design` 编译、`wiki` / `saas` 桥接与本地 HTTP 实测）。
- `templates/shared/`：轻量静态模板共用的 A7s 6 层样式令牌（10 套 MIT 预设 + 原创 `designbookmark`）、`motion.css`、10 套 OFL 字体、`DESIGN.md` 编译器、`.agents/skills/`（`design-theme` / `security-scan` / `launch-audit`）、`asset-headers.ts`、`dev-ports.mjs`、`bundle-budget.mjs`、多语言 `i18n.ts`、SEO/GEO/IndexNow 脚本与部署指南。
- `templates/lite/`：内容与导航目录站模板（静态预渲染，分类/方法/隐私/404 零 JS，零 React）。
- `templates/wiki-farm/` 按 wiki.profile=farm 注入种植、收益与送礼查询。
- Wiki 独立预览运行 pnpm wiki:offline。输出仅保存在站点 docs/internal。
- `templates/wiki-game/` 按 wiki.profile=game 生成游戏图鉴、材料清单和版本检查。复用 Wiki 入口。
- `templates/wiki/`：Markdown 知识库模板（安全编译、`[[slug]]` 双向/反向链接、三栏 TOC、离线搜索、RSS、无 JS 移动导航）。
- `templates/tool/`：纯浏览器工具站模板（React 19 + A7s Base UI 原语组件 + 零 JS 隐私/404 页）。
- `templates/commerce/` 由 scripts/lib/commerce.mjs 按 commerce.enabled 装配。SaaS 原位接入，轻量站使用同仓库 commerce-server/。保留 A7s starter.json 和上游迁移。站主负责凭证、商品与交付。见 [站内支付](templates/commerce/guide.md)。
- `templates/payments/`：供 `lite`/`wiki`/`tool` 按需启用的可选支付套件（Waffo Pancake 默认 / Dodo Payments 备选，四态隔离）。
- `templates/saas-overlay/`：叠加在官方 A7s Builder v1.8.0 Commerce 之上的站点与测试配置（`xiaoyi-geo-check.mjs`、`xiaoyi-verify-live.mjs`、`xiaoyi-indexnow.mjs`、`xiaoyi-saas-guide.md`）。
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
pnpm create:site --template app --config examples/app-invitation.json --target ../xiaoyi-starter-verify/demo-app --plan
pnpm create:site --template saas --config examples/saas-app.json --target ../xiaoyi-starter-verify/demo-saas --plan
```

## v0.13.0 体验和验收

- templates/shared/docs/experience.md 定义六种方向。静态站用 theme.direction 选择。
- pnpm ux:check --target <站目录> 检查六档视口。SaaS 需加 --origin 指向回环地址。
- 生产可选统计仅发送固定事件。支付、广告和统计检查按站执行。
- 新建 SaaS 只替换首页占位组件。站主维护 ProductHome、文案和业务逻辑。
- 静态同步纳入商业模块。数据库迁移、依赖与站主页面保留人工判断。

## v0.11.0 轻量站变现

- Tool 买断使用 examples/tool-paid-waffo.json 或 --with-payments waffo。先 pnpm build，再 pnpm payment:preview。详见 [一次性购买](templates/one-time/docs/one-time.md)。Dodo 保留原基础套件。
- Wiki 和 Lite 可选 --with-ads adsense 或 --with-ads adsterra。示例为 examples/wiki-adsense.json 和 examples/wiki-adsterra.json。详见 [广告与同意管理](templates/ads/docs/ads.md)。预览仅占位。按站二选一。
- 默认关闭。旧轻量套件不接受订阅。完整 Commerce 账户模式支持订阅。真实商户、广告账户和发布单独授权。
