# 新站需求表（给后续 AI 的立项输入卡 · v0.17.1）

以后每次要从 `xiaoyi-starter` 开新站，先填写下表（未知信息**必须标为「待验证」**，不要编造数据或付费证据；纯免费工具明确写**「暂无收费计划」**）。AI 读取此表后，即可选定模板并生成独立的站点配置 JSON。

## 游戏攻略站附加问题

玩家在哪个平台和补丁下卡在哪一步？能否提供可核验的攻略来源和可使用的素材？主任务需要表格、地图、配方还是分阶段提示？确定下个补丁的维护人。种植收益和送礼查询先看 [模拟经营手册](../templates/wiki-farm/docs/farm-wiki.md)。合成任务用 examples/wiki-game.json 与[玩法选择表](../templates/wiki-game/docs/game-wiki.md)核实适用范围。

## 组合决策

列出首个任务所需的输入格式、输出格式、是否跨设备保存、身份主体与授权来源。涉及服务端时写明存储、删除和保留规则。只在明确要求时配置收款。按母工程 docs/capabilities.md 选择预设。用 --plan 核对传递依赖、冲突和验收清单。

## 明确收费时补充

确认购买主体、买断或订阅、是否有积分或补差、允许的渠道、交付时如何查权。五种模板均可选 commerce.enabled。与旧 payments 套件二选一。自测须使用专用账户或项目。分开登记模拟、沙箱、正式自测和客户实付。
## 建站记录

记录需求确认时间、首个用户动作、验收证据、上线版本和观测区间。正式数据排除内部测试与自付。计时从确认需求到首次可用验收，模板生成用时单列。分别登记公共、站型、已有行业扩展和站内文件改动。新站从母工程 docs/maintenance.md 查命令。

## 1. 立项前七问

| 序号 | 问题 | 填写内容（未知项标「待验证」） |
| --- | --- | --- |
| 1 | **为谁创造价值？（目标人群）** | 例：需要整理会议纪要、关键词清单或 CSV 文本的海外运营 / 独立开发者 |
| 2 | **他们正在遭遇什么具体困境？** | 例：复制粘贴后的名单夹杂前后空格、空行和重复项，手工清理容易出错 |
| 3 | **他们现在如何解决这个问题？** | 例：Excel/Sheets 去重、在线工具（担心上传隐私）或写正则脚本 |
| 4 | **我们能够提供哪些更好的价值？** | 例：打开即用、默认区分大小写且保留中文/emoji、实时查看前后差异、文本永不上传 |
| 5 | **用户如何发现并感受到这些价值？** | 例：搜索具体长尾词进入 → 首屏直接输入/载入示例 → 3 秒拿到可复制或下载的 UTF-8 结果 |
| 6 | **有什么真实证据表明他们需要它，且愿意付费？** | 例：待验证 / 免费工具暂无收费计划（若有搜索词量、竞品评分或社区提问，附真实来源） |
| 7 | **能否以可持续的成本长期提供这种价值？** | 例：纯前端静态站托管于 Cloudflare Static Assets，无数据库/AI API 边际成本 |

## 2. 五种项目选型判断

- 选 **`lite`（内容和导航站）**：核心任务是「按需求查找、筛选、比较资源，核对来源与状态后决定是否继续」（0 后端）。
- 选 **`wiki`（Markdown 知识库 / Wiki 站）**：核心任务是「系统化查阅手册/攻略、通过 `[[slug]]` 双向链接与离线搜索找答案」（0 后端）。
- 选 **`app`**：创作后需要独立链接、他人访问或撤销。选择 examples/app-invitation.json。先核对权限与持久化范围。
- 选 **`tool`（纯浏览器工具站）**：核心任务是「粘贴/输入本地内容 → 即时计算/转换 → 核对差异并复制或下载结果」（0 后端，隐私优先）。
- 选 **`saas`（全栈 SaaS 站，桥接官方 A7s Builder v1.8.0 `modules/commerce`）**：必须登录跨设备同步、订阅/积分账本、拒付/退款管理或后台运维（详见 [saas-expansion.md](saas-expansion.md)）。

## 3. 站点基础配置映射（对应 `examples/*.json`）

| 需求项 | 映射配置字段 | 默认约定 |
| --- | --- | --- |
| 品牌名 / 短徽标 | `brand.name` / `brand.shortName` | 唯一、清晰、无占位词 |
| 强调色 | `brand.accentColor` | 6 位 hex（克制单色，零紫色） |
| 一句话价值主张 | `brand.tagline` | 面向海外用户的英文短句 |
| 联系邮箱 | `brand.contactEmail` | 预览可用 `*.example`，正式构建前必换真实邮箱 |
| 前台语言 | `site.defaultLocale` / `site.supportedLocales` | 默认 `["en"]`；`lite`/`wiki`/`tool` 可传 `--locales en,zh-CN,ja,ko,de,es,fr,pt-BR` |
| 域名与环境 | `site.url` / `environment` / `noindex` | 新站默认 `preview` + `noindex: true` |
| 主题风格 | `theme.preset` / `theme.mode` | 支持 `--design <slug>`（11 套离线纯 MIT，含 `designbookmark`） |
| 收录与 IndexNow | `allowIndexingInProduction` / `seo.indexNow.enabled` | 仅公开生产站启用，且每站单独生成 Key |
| 功能开关（静态三站） | `features.{login,payments,ai,ads,thirdPartyAnalytics}` | 全部默认 `false`；按需支付传 `--with-payments waffo\|dodo` |
| SaaS 模块（`saas`） | `a7s.modules` / `--a7s-modules` | 默认 `["commerce"]`；可按需扩展 `marketing` / `sandbox` / `media` 等 |
| 数据来源（`lite`） | `--data <path>` 或 `--sample-only` | 默认只读六条内置示例。用 `--data` 或 `dataSource.localPath` 明确指定可公开的数据。用 `--sample-only` 忽略外部数据 |
| 工具默认文件名（`tool`） | `tool.downloadFilename` | 文本工具用 .txt。图片工具用 .png、.jpg、.jpeg 或 .webp。见 [创作站说明](studio.md) |

## 4. 给 AI 的开新站最短指令模板

```text
请使用 xiaoyi-site-launch 技能（读取 xiaoyi-starter/AGENTS.md 与 xiaoyi-starter/docs/new-site-intake.md）。
根据我下面的「新站需求表」，先生成一份独立的 JSON 配置文件，
执行 pnpm create:site --template <lite|wiki|tool|app|saas> --config <配置文件> --target ../<新站目录> [--design <slug>] [--locales <csv>] [--with-payments <waffo|dodo>] [--a7s-modules <csv>] --plan 让我确认；
确认后再实际生成、安装并跑完对应模板的本地门禁检查。
```
