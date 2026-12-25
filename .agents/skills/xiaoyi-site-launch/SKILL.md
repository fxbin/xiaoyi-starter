---
name: xiaoyi-site-launch
archetype: general
description: 使用 xiaoyi-starter（v0.9.0）一句话开新站：从立项前七问收敛需求、选定模板（lite 目录站 / wiki 知识库 / tool 纯浏览器工具 / saas 官方 A7s Builder v1.8.0 Commerce 桥接），生成配置 JSON、--plan 预演、建站、跑完本地门禁并交付。用户说「帮我开一个新站」「用 xiaoyi-starter 建站」「做成海外目录站/Wiki站/工具站/SaaS站」时触发；纯市场验证或判断是否值得做时先独立调研，已有站点的单文件修 bug 不自动触发。
---

# 一键建站（xiaoyi-site-launch）

用统一的母工程 `xiaoyi-starter`（`v0.9.0`），把「给谁解决什么问题、用户要得到什么结果」直接转化为独立、可维护、通过门禁检查的新站工程。

## When To Use & Scope

- **适用**：立项已基本明确，需要新建海外目录站、Wiki 知识库、纯浏览器工具站或全栈 SaaS 站，或基于模板生成可本地验收的 MVP。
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

参考 `docs/new-site-intake.md`，向用户确认或从输入提取七项信息：
1. 目标人群；2. 具体困境；3. 现有替代方案；4. 更好的交付价值；5. 用户发现与首屏体验路径；6. 真实需求/付费证据（免费工具明写「暂无收费计划」）；7. 长期交付成本。

若用户只给一句话，先补全合理技术默认值，并把未证实的商业假设明确标为「待验证」。

### 2. 模板选型与可选参数

| 模板 (`--template`) | 适用场景 | 核心架构 |
| --- | --- | --- |
| **`lite`** | 目录站、资源导航站 | 零后端静态预渲染 + RSS + 死链巡检（约 19 KB gzip） |
| **`wiki`** | Wiki 百科、攻略、文档手册 | 零后端 Markdown 编译 + `[[slug]]` 双向/反向链接 + 三栏 TOC + 离线搜索（约 17 KB gzip） |
| **`tool`** | 纯浏览器端工具（隐私优先） | 零后端 React 19 + Base UI 工作台，输入留本地不上传（约 99 KB gzip） |
| **`saas`** | 全栈 SaaS（账号、订阅、积分、拒付/退款） | **桥接官方 A7s Builder v1.8.0 `modules/commerce`**（15 个不可变迁移 + 三渠道支付 + Admin）+ 无侵入 XiaoYi 叠加层 |

按需附加参数：
- `--design <slug>`：11 套离线纯 MIT 预设（如 `designbookmark`、`vercel`、`apple`、`claude`、`ibm` 等）。
- `--locales <csv>`：`lite`/`wiki`/`tool` 多语言物理目录路由（如 `en,zh-CN,ja`）。
- `--with-payments waffo|dodo`：`lite`/`wiki`/`tool` 按需注入可选支付套件（默认 **Waffo Pancake**，备选 **Dodo Payments**）。
- `--data <path>` 或 `--sample-only`：`lite` 目录数据导入。
- `--a7s-modules <csv>` / `--a7s-source <path>`：`saas` 扩展模块（默认 `commerce`，可选追加 `marketing`、`sandbox`、`media` 等）或指定本地 A7s 检出（默认缓存 `~/.cache/xiaoyi-starter/a7s-builder-88de6702858e`）。

### 3. 生成独立站点配置 JSON

复制 `examples/` 下对应示例作为起点：
- 新站默认 `"environment": "preview"`、`"noindex": true`、`"allowIndexingInProduction": false`。
- 明确要求收款时首选 **Waffo Pancake**，备选 **Dodo Payments**；四态账本严格隔离（`simulation` / `sandbox` / `live_self_test` / `live_customer`）。
- 仅在有真实官方链接时填写 `brand.sameAs`、`directory.submitUrl` 等外链。

### 4. 先 `--plan` 预演，再实际生成

```sh
# 在仓库根目录执行
# 预演（零写入，确认文件清单、设计预设与模块）
pnpm create:site --template <lite|wiki|tool|saas> --config <config.json> --target ../<site-slug> --plan
# 确认无误后正式生成
pnpm create:site --template <lite|wiki|tool|saas> --config <config.json> --target ../<site-slug>
```

目标目录非空时生成器会拒绝覆盖，必须先核实原文件用途再处理。

### 5. 按模板跑通全套本地门禁

- **`lite` / `wiki` / `tool`**：
  ```sh
  cd ../<site-slug>
  pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm security:scan && pnpm build && pnpm budget:check && pnpm deploy:check
  ```
  公开上线前补跑 `pnpm build:live && pnpm deploy:check:live`（拒绝占位域名与 SVG OG 图），并用 390px 与 1440px 视口核验核心流程与无脚本可读性；后续共享层升级可用 `xiaoyi-starter` 的 `pnpm sync:plan --target <站目录>`。

- **`saas`（A7s Builder v1.8.0 Commerce）**：
  ```sh
  cd ../<site-slug>
  pnpm install && pnpm typecheck && pnpm security:scan && pnpm xiaoyi:check && pnpm test:core && pnpm build
  ```
  严禁改动 `starter.json` 与 `commerce/migrations/0001..0015`；升级 SaaS 核心**只能**走上游 `A7s scripts/upgrade.mjs`（禁用 `xiaoyi-starter sync:site`）。

### 6. 交付与上线边界

1. 产物留在独立项目目录 `../<site-slug>`。
2. 记录验证范围与尚未确认的事项。
3. 如用户后续明确授权上线到生产域名，先完成健康检查确认 `/`、`robots.txt`、`sitemap.xml` 与 `/<32-hex>.txt` 均返回 200，再按 `pnpm verify:live -- --dry-run` → `pnpm seo:indexnow -- --from-dist --dry-run` 预演后提交。

## Output Checklist

交付时简洁汇报：新站路径、所用模板与版本、配置/内容修改入口、已通过的本地检查与实测结果（含构建体积/安全扫描/双视口情况），以及尚未实测的云端/支付/真机边界。
