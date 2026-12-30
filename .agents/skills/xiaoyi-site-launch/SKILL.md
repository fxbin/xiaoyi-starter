---
name: xiaoyi-site-launch
archetype: general
description: 使用 xiaoyi-starter（v0.17.1）一句话开新站：从立项前七问收敛需求、选定模板（lite 目录站 / wiki 知识库 / tool 纯浏览器工具 / app 匿名分享 / saas 官方 A7s Builder v1.8.0 Commerce 桥接），生成配置 JSON、--plan 预演、建站、跑完本地门禁并交付。用户说「帮我开一个新站」「用 xiaoyi-starter 建站」「做成海外目录站/Wiki站/工具站/轻量应用/SaaS站」时触发；纯市场验证或判断是否值得做时先独立调研，已有站点的单文件修 bug 不自动触发。
---

# 一键建站（xiaoyi-site-launch）

在 xiaoyi-starter 仓库根目录执行命令。所有相对路径以该目录为起点。用独立目录生成新站。

## When To Use & Scope

- **适用**：立项已基本明确，需要新建海外目录站、Wiki 知识库、纯浏览器工具站、匿名创作应用或全栈 SaaS 站，或基于模板生成可本地验收的 MVP。
- **不适用**：
  - 仅评估想法值不值得做、查词和竞品替代比较 → 先做市场调研。
  - 修改既有站点的局部样式或单文件缺陷 → 直接进原仓库按其 `AGENTS.md` 处理。
- **硬边界**：
  - 未知市场数据、收入、评分、作者或使用量一律标为 **「待验证」**，严禁编造。
  - 未经用户明确授权，**禁止**部署到 Cloudflare、绑定域名、创建远端仓库/推送、接入真实支付密钥或向 `api.indexnow.org` 发起正式提交。
  - 内部调研与运营复盘类文档统一放入 `.gitignore` 的 `docs/internal/`，**绝不提交进 Git、不打进构建产物**。
  - 禁止在 `xiaoyi-starter` 母工程内部生成新站；目标目录必须是母工程外的空目录或不存在路径（如 `../<slug>`）。

## Workflow（6 步流水线）

### 1. 立项前七问收敛

参考[新站需求表](../../../docs/new-site-intake.md)，向用户确认或从输入提取七项信息：
1. 目标人群；2. 具体困境；3. 现有替代方案；4. 更好的交付价值；5. 用户发现与首屏体验路径；6. 真实需求/付费证据（免费工具明写「暂无收费计划」）；7. 长期交付成本。

若用户只给一句话，先补全合理技术默认值，并把未证实的商业假设明确标为「待验证」。

### 2. 模板选型与可选参数

默认从通用建站基础开始，按明确业务选择能力。行业样例仅在用户任务确实需要时启用。

| 模板 (`--template`) | 适用场景 | 核心架构 |
| --- | --- | --- |
| **`lite`** | 目录站、资源导航站 | 零后端静态预渲染 + RSS + 死链巡检（首页预算 35 KiB gzip） |
| **`wiki`** | Wiki 百科、攻略、文档手册 | 零后端 Markdown 编译 + `[[slug]]` 双向/反向链接 + 三栏 TOC + 离线搜索（约 17 KB gzip） |
| **`tool`** | 纯浏览器端工具（隐私优先） | 零后端 React 19 + Base UI 工作台，输入留本地不上传（约 99 KB gzip） |
| **`app`** | 无账号创作和跨设备收件 | examples/app-invitation.json，按需留言、定时和撤销。SQLite 本机，Worker + D1 另验。 |
| **`saas`** | 全栈 SaaS（账号、订阅、积分、拒付/退款） | **桥接官方 A7s Builder v1.8.0 `modules/commerce`**（15 个不可变迁移 + 三渠道支付 + Admin）+ 无侵入 XiaoYi 叠加层 |

新站需要多项独立能力时优先走 preset + capabilities。先读 docs/capabilities.md。按需从 examples/composed-access.json 或 examples/composed-tool.json 复制所需字段。默认不选支付。明确账户还是匿名项目、读写格式、存储位置和交付条件。预演检查 composition.nodes、commands、backend。生成后执行 pnpm install --frozen-lockfile，有 commerce-server 再执行 pnpm capabilities:install，最后执行 pnpm verify:capabilities。接入时读生成站 docs/capabilities.md。样站验收不替代产品交付验证。

仅在明确要求收款时组合支付。五类模板都可选 commerce.enabled。参考 examples/tool-commerce.json 和 examples/saas-commerce.json。只选明确要求的渠道，默认 Waffo。不要叠加 --with-payments 或旧 payments。账户模式支持订阅与积分。匿名模式按项目买断与恢复。差价升级需要原单。

完整支付按 templates/commerce/guide.md 验收。轻量站单独进入 commerce-server/，SaaS 留在根目录。运行 pnpm test:commerce、pnpm test:xy-commerce 和 pnpm test:e2e:commerce:mock。交接时列明同源路由、商户测试、迁移和受保护交付的实测范围。
图片工具使用 examples/tool-image.json。创作示例只含英文。换任务时修改 studio.task 与 tests/primary.mjs。创作站不接收默认买断套件。参见 docs/studio.md。

模拟经营、种植日历、作物收益或礼物攻略选 wiki.profile=farm。以 examples/wiki-farm.json 预演，读 templates/wiki-farm/docs/farm-wiki.md。核对成熟计时、再生和补种。无商业功能的 Wiki 本地预览构建后可运行 pnpm wiki:offline。

游戏合成与材料图鉴选择 wiki.profile=game，先查 `pnpm ui:find "游戏图鉴" --template wiki`，以 examples/wiki-game.json 预演。按 templates/wiki-game/docs/game-wiki.md 确定玩法、用户任务、主题资产、补丁和来源。样例只实现查物品与直接配方。地图、榜单和兑换码另行设计。不得带演示内容发布。

按需附加参数：
- `--design <slug>`：11 套离线纯 MIT 预设（如 `designbookmark`、`vercel`、`apple`、`claude`、`ibm` 等）。
- `--locales <csv>`：`lite`/`wiki`/`tool` 按配置启用语言，默认不扩展路由。内置 `en,zh-CN,ja,ko,de,es,fr,pt-BR` 界面。八语参考 `examples/*-eight.json`。正文和品牌另备译文。
- 如需目录专题，参照 `examples/curated-data.json`。按需在母工程启动 `pnpm directory:studio --target <目录站路径>`。仅审核后写入站点数据。详见 `docs/directory-studio.md`。
- `--with-payments waffo|dodo`：`lite`/`wiki`/`tool` 按需注入可选支付套件（默认 **Waffo Pancake**，备选 **Dodo Payments**）。
- `--data <path>` 或 `--sample-only`：默认使用内置示例。仅导入获准公开的目录数据。
- `--a7s-modules <csv>` / `--a7s-source <path>`：`saas` 扩展模块（默认 `commerce`，可选追加 `marketing`、`sandbox`、`media` 等）或指定本地 A7s 检出（默认缓存 `~/.cache/xiaoyi-starter/a7s-builder-88de6702858e`）。

### 视觉和任务决策

读母工程 templates/shared/docs/ui-system.md 与 experience.md。执行 `pnpm ui:find "用户任务关键词" --template 站型`。核实所选样例的前置条件，说明选用和舍弃原因。先写用户动作、可见结果、主按钮及失败后的恢复路径。只借鉴层级、密度和节奏，不复制案例资产。分别选择 theme.direction 和 --design。目录默认 gallery，知识库 editorial，工具 utility，SaaS professional。需要更鲜明或留白更多时选 playful 或 premium。

### 3. 登记需求起点并生成配置

需求明确且获准实际建站后，在母工程执行 `pnpm sites:start --target <目标绝对路径> --goal "可验收的用户任务"`，再开始配置和业务开发。仅预演不登记。已有记录保留原始起点。每次从 docs/maintenance.md 核对维护流程。

复制 `examples/` 下对应示例作为起点：
- 新站默认 `"environment": "preview"`、`"noindex": true`、`"allowIndexingInProduction": false`。
- 明确要求收款时首选 **Waffo Pancake**，备选 **Dodo Payments**；四态账本严格隔离（`simulation` / `sandbox` / `live_self_test` / `live_customer`）。
- 仅在有真实官方链接时填写 `brand.sameAs`、`directory.submitUrl` 等外链。

### 4. 先 `--plan` 预演，再实际生成

```sh
# 在仓库根目录执行
# 预演（零写入，确认文件清单、设计预设与模块）
pnpm create:site --template <lite|wiki|tool|app|saas> --config <config.json> --target ../<site-slug> --plan
# 确认无误后正式生成
pnpm create:site --template <lite|wiki|tool|app|saas> --config <config.json> --target ../<site-slug>
```

目标目录非空时生成器会拒绝覆盖，必须先核实原文件用途再处理。

### 5. 按模板跑通全套本地门禁

Chrome 查看 docs/internal/ux 的六档截图。需要比较方向时给 ux:check 加 --themes。母工程运行 `pnpm ui:score --target <站路径>`。人工 40 分单独按 docs/ui-review.md 复核。先按业务更改任务断言。SaaS 运行本地预览，再从母工程运行 pnpm ux:check --target <站路径> --origin http://127.0.0.1:<实际端口>。核对 ProductHome 与价格。若选广告或 metrics，按站接好许可管理。统计默认关闭，预览不能证明收入或真实流量。

- **`lite` / `wiki` / `tool` / `app`**：
  ```sh
  cd ../<site-slug>
  pnpm install --frozen-lockfile && pnpm verify:local
  ```
  公开上线前补跑 `pnpm build:live && pnpm deploy:check:live`（拒绝占位域名与 SVG OG 图），并用 390px 与 1440px 视口核验核心流程与无脚本可读性；后续共享层升级可用 `xiaoyi-starter` 的 `pnpm sync:plan --target <站目录>`。

- **`saas`（A7s Builder v1.8.0 Commerce）**：
  ```sh
  cd ../<site-slug>
  pnpm install --frozen-lockfile && pnpm typecheck && pnpm security:scan && pnpm xiaoyi:check && pnpm test:core && pnpm build
  ```
  严禁改动 `starter.json` 与 `commerce/migrations/0001..0015`；升级 SaaS 核心**只能**走上游 `A7s scripts/upgrade.mjs`（禁用 `xiaoyi-starter sync:site`）。

### 6. 交付与上线边界

已有外部项目用 sites:adopt。原型改由正式工程接续时用 sites:promote。仅退役用 sites:archive。三者默认预演，仅改母工程本机登记。不得代替文件清理或项目迁移。

在双视口实测用户任务并留存证据后，从母工程执行 `pnpm sites:ready --target <站目录> --evidence <验收记录路径>`。用 `pnpm sites:status` 核对耗时及公共、站型、行业、站内四列。优先传 docs/internal/ux/report.json。源码或产物变动后需要重建和重测。不得仅凭构建通过标记可用。

生产发布后按实际部署版本核对搜索、完成任务人数、实付和退款。数据有来源并排除 QA 后，用 `pnpm sites:feedback --target <站目录> --input <本机汇总文件>` 登记。缺少证据标待验证。静态站、SaaS 自有文件分别用 sync:plan、overlay:plan。A7s 核心使用官方升级预演。

1. 产物留在独立项目目录 `../<site-slug>`。
2. 记录验证范围与尚未确认的事项。
3. 源码推送与上线分别确认授权。轻量站用 pnpm release:prepare 和 pnpm release:check 核对远端和产物。App 核对数据库绑定与恢复点。上线后运行 pnpm verify:live 校验版本和索引指令。SaaS 显式传 --revision=<完整提交SHA> 并配置版本端点。仅健康探测不得算作版本验证。实际试走核心流程并检查公开 URL 后，才预演和提交 IndexNow。

## Output Checklist

交付时简洁汇报：新站路径、所用模板与版本、配置/内容修改入口、已通过的本地检查与实测结果（含构建体积/安全扫描/双视口情况），以及尚未实测的云端/支付/真机边界。

## v0.11.0 轻量站变现

- Tool 买断使用 examples/tool-paid-waffo.json 或 --with-payments waffo。先 pnpm build，再 pnpm payment:preview。详见 [一次性购买](../../../templates/one-time/docs/one-time.md)。Dodo 保留原基础套件。
- Wiki 和 Lite 可选 --with-ads adsense 或 --with-ads adsterra。示例为 examples/wiki-adsense.json 和 examples/wiki-adsterra.json。详见 [广告与同意管理](../../../templates/ads/docs/ads.md)。预览仅占位。按站二选一。
- 默认关闭。轻量站不接受订阅。真实商户、广告账户和发布单独授权。
