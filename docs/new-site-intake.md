# 新站需求表（给后续 AI 的立项输入卡）

以后每次要从 `xiaoyi-starter` 开新站，先填写下表（未知信息**必须标为「待验证」**，不要编造数据或付费证据；纯免费工具明确写**「暂无收费计划」**）。AI 读取此表后，即可选定模板并生成独立的站点配置 JSON。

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

## 2. 模板选型判断

- 选 **`lite`（内容和导航站）**：核心任务是「按需求查找、筛选、比较资源，核对来源与状态后决定是否继续」。
- 选 **`tool`（浏览器工具站）**：核心任务是「粘贴/输入本地内容 → 即时计算/转换 → 核对差异并复制或下载结果」。
- 暂不选本模板（读 [saas-expansion.md](saas-expansion.md)）：必须登录跨设备同步、必须调用收费 AI API、或已验证需要直接收款交付。

## 3. 站点基础配置映射（对应 `examples/*.json`）

| 需求项 | 映射配置字段 | 默认约定 |
| --- | --- | --- |
| 品牌名 / 短徽标 | `brand.name` / `brand.shortName` | 唯一、清晰、无占位词 |
| 强调色 | `brand.accentColor` | 6 位 hex（克制单色，零紫色） |
| 一句话价值主张 | `brand.tagline` | 面向海外用户的英文短句 |
| 联系邮箱 | `brand.contactEmail` | 预览可用 `*.example`，正式构建前必换真实邮箱 |
| 前台语言 | `site.defaultLocale` / `site.supportedLocales` | 默认 `["en"]`；只列实际已翻译的语言 |
| 域名与环境 | `site.url` / `environment` / `noindex` | 新站默认 `preview` + `noindex: true` |
| 主题风格 | `theme.preset` / `theme.mode` | `vercel` \| `claude` \| `slate`，`light` \| `dark` \| `system` |
| 收录与 IndexNow | `allowIndexingInProduction` / `seo.indexNow.enabled` | 仅公开生产站启用，且每站单独生成 Key |
| 功能开关 | `features.{login,payments,ai,ads,thirdPartyAnalytics}` | 全部默认 `false` |
| 数据来源（Lite） | `--data <path>` 或 `--sample-only` | 保留真实 `id`/来源/`commit`/`tested: false`；无数据用诚实示例 |
| 工具默认文件名（Tool） | `tool.downloadFilename` | 小写英文短横线 `.txt`，与隐私承诺一致 |

## 4. 给 AI 的开新站最短指令模板

```text
请读取 xiaoyi-starter/AGENTS.md 与 xiaoyi-starter/docs/new-site-intake.md。
根据我下面的「新站需求表」，先生成一份独立的 JSON 配置文件，
执行 pnpm create:site --template <lite|tool> --config <配置文件> --target ../<新站目录> --plan 让我确认；
确认后再实际生成、安装、跑完 lint/typecheck/test/build/deploy:check，并在 390 与 1440 像素下核验核心流程。
```
