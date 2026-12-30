# XiaoYi Starter 维护手册

能力组合站先核对 capabilities.json 和生成基线。若启用账号或支付，单独核对生成后端中的应用迁移与入口。执行 pnpm verify:capabilities 后再记录实测。

v0.17.1 · 从母工程根目录执行以下命令。需要 Node 24、pnpm 10 或更新版、Git 和 curl。维护结果存入本机 `docs/internal/maintenance/`，不要提交或随站分发。

## 每周先读报告

```sh
pnpm upstream:check
pnpm upstream:diff
pnpm sites:status
pnpm upstream:weekly --verify-new
```

- check 对照 [正式发布](https://github.com/A7s-AI/a7s-builder/releases/latest) 和官方 Git 标签，核对完整提交。拒绝预发布版本。同名标签变动、发行版本低于锁定版或网络失败需要人工复核。
- diff 默认比较锁定版与最新正式版。可用 `pnpm upstream:diff --from v1.7.1 --to v1.8.0` 重看历史差异。路径按账号、交易、数据库、构建与静态复用分组。分组会重叠，正式决策要看具体改动和发布说明。
- weekly 输出带 UTC 时间戳的 Markdown 与 JSON。默认只报告。传 --verify-new 时，只有正式版本更高才运行候选验证。失败保留本地报告并返回非零退出码。按需自行配置定时任务。临时目录和独立进程环境用于隔离站点，仍在本机执行官方仓库的代码。若只需检查，省略 --verify-new。
- sites:status 自动发现母工程同级一层目录及主动登记的站点。可用 --root 指定其他扫描目录。创建版本、共享层版本和 A7s 版本分别列示。缺失站点不会静默消失。没有清单的旧项目不自动纳入。配置写有生产域名也不能证明已经发布。

## 怎样验证一个候选版本

```sh
pnpm upstream:verify
pnpm upstream:verify --from v1.5.1 --to v1.8.0
pnpm upstream:verify --mock
```

默认从 v1.7.1 升到当前锁定版。指定更新的 --to 时默认从当前锁定版开始。--source 可指向已有 A7s Git 仓库作为对象来源，始终在独立临时目录签出指定提交。缺少对象时从官方仓库获取。官方升级脚本和候选依赖只应在可信的开发机上运行。

1. 用原版生成器创建旧版 Commerce 站。冻结安装，初始化全新本地 D1 测试库。
2. 运行官方 --plan。核对源版本、目标版本、冲突和已发布迁移。遇到旧迁移被修改或需要合并，停止自动应用。
3. 仅在临时站运行 --apply-safe，比较原首页和迁移。检查数据库指向回环地址的 test 实例，再对该临时库执行本地迁移和 --verify。确认数据库身份、历史、版本、类型和构建。
4. 另建带 XiaoYi 扩展的候选新站。逐项核对 overlayPaths 与新站实际未变文件，拒绝缺失、残留和基线漂移，检查安全扫描、站点检查、核心测试和构建。--mock 额外运行上游 Playwright 模拟交易，要求当前项目对应的 Chromium，缺少浏览器不得标为通过。
5. 旧站演练使用官方标准样本。新站单独复核 XiaoYi 叠加层。用户定制、真实流量与生产数据库的兼容性须逐站验收。不会自动更新版本锁、上线、提交 IndexNow 或使用真实支付。

### 模拟交易环境

`--mock` 只运行上游的本地模拟套件。测试库与真实商户隔离。它需要 Playwright 指定的浏览器版本。先从已冻结安装的同版 Commerce 样站执行以下命令。需要联网下载匹配版本时，只写独立缓存。

```sh
PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/xiaoyi-starter/ms-playwright" pnpm exec playwright install chromium
```

回母工程执行 `pnpm upstream:verify --mock`。浏览器查找顺序为显式 PLAYWRIGHT_BROWSERS_PATH、已存在的项目浏览器缓存、系统用户 Playwright 缓存。不能用更改版本目录名代替匹配版本。演练返回 verifiedOverlay 表示实际核对过的叠加文件。overlayManualMerge 单独列出人工合并项。

## 决定采用新版时

- 先阅读 [A7s 升级指南](https://github.com/A7s-AI/a7s-builder/blob/main/UPGRADING.md)。账号、计费、数据修复优先评估，新增功能按需求选择。演练通过后仍需决定是否采用。
- 在独立分支更新 scripts/lib/constants.mjs 的 PREVIOUS_A7S、UPSTREAM_A7S.tag 与完整 commit。保留历史来源。同步更新母工程版本、SaaS 模块列表、迁移检查、使用说明、技能和样本。运行 pnpm lint、pnpm test、五模板独立构建和跨版本模拟测试。
- 每个已有 SaaS 站从干净副本开始，使用目标版本的 `node <新版目录>/scripts/upgrade.mjs --target <站目录> --plan`。复核 owner 文件、人工合并项与迁移。测试适配文件 `tests/e2e-commerce/vite.e2e.config.ts` 需要人工合并。只在 Commerce 模拟测试中让 Vite 优先提供资源。若新版已解决，移除适配并复测。
- 对现有站的文件升级、远程数据库迁移和部署分别确认范围。先留存文件、数据库恢复点和必要的订单记录。核对目标账号、数据库与环境，遵循目标版本给出的迁移及写入暂停要求。迁移前可回退文件。迁移后按兼容性和新增交易重新评估恢复方案。不要用旧备份覆盖新订单。
- 先验证一个站，再扩大范围。检查登录、授权、订单回调、退款、交付、搜索入口与自有功能。不要把临时库演练等同于生产验收。

## 静态站和 SaaS 扩展如何同步

```sh
pnpm sync:plan --target ../my-static
pnpm sync:site --target ../my-static --apply
pnpm overlay:plan --target ../my-saas
pnpm overlay:sync --target ../my-saas --apply
```

先看差异，备份后才按站应用。命令默认预演，只有 --apply 写入。已有修改、删除和冲突保留原状。应用允许快进无冲突项，仍有冲突时不推进共享版本。同步前后保持目录静止，发生中断从版本控制恢复或重新预演。

SaaS 的可同步清单在 scripts/lib/template-files.mjs。以 overlayPaths 的实际路径为准。基线写在 xiaoyi.overlay.json，保留原始创建版本。无基线旧站只认领一致文件。差异须逐份复核，再同步。品牌、站点配置、包清单、测试配置和上游源码单独比对。静态站同步 templates/shared 和已启用的 payments、one-time、ads。业务页面、数据库迁移、密钥、包清单和锁文件另核。旧站缺少模块基线时只接管内容一致的文件。模块冲突时暂停商业文件快进。共享版本不代表站主已采用新业务界面。

## 从确定需求开始计时

```sh
pnpm sites:start --target ../my-site --goal "把原始名单整理成可下载的去重文本"
# 按建站技能生成配置、预演、生成、开发并完成浏览器验收
pnpm sites:ready --target ../my-site --evidence ../my-site/docs/internal/ux/report.json
pnpm sites:status
```

开始时父目录需存在，目标可尚未创建。记录真实需求确认时刻，首次验收后冻结。ready 检查构建产物与非空证据文件，保存证据类型、文件名和摘要。使用浏览器 JSON 时按 ui:score 复核当前指纹与任务。人工验收可传 Markdown，单独标记 manual。任务是否可用由验收人依据内容判定。耗时为墙钟秒数，包含等待时间。不得用工程创建时间倒推历史项目。

周报按四列记录改动。旧站或旧登记缺基线的列显示待核。各列是文件差异数，包含新增和删除，不能相加当成开发工时。

| 范围 | 统计来源 |
|---|---|
| 公共 | scripts/lib、templates/shared、payments、ads 和 one-time 下的代码、配置与资源 |
| 站型 | 当前 lite、wiki、tool 或 saas-overlay 目录 |
| 行业 | 若已有明确选项，单列对应 Wiki 扩展的修改 |
| 站内 | 目标源码、内容、公开素材、测试、脚本和根配置。用生成时 generatedFiles 做基线，受管文件取最近同步哈希 |

前三列比较 start 和 ready 两次母工程快照。前次登记没有站型基线时延续旧口径。同期其他改动也会计入，建议使用独立工作区。站内一列独立计算，忽略隐藏目录、密钥示例、构建输出、路由生成文件和依赖目录。定制路径见 ready.custom。站主定制计数与同步预演中的受管文件差异范围不同。

对原有站点先做 sync:plan。旧站不要伪造生成时基线。若未更新 package.json 的本地快捷命令，仍可逐项运行既有命令。启用新评分前，需在验证过同步结果后重新构建生成指纹。

## 上线后的反馈

用 `pnpm sites:feedback --target ../my-site --input ../observations.json` 登记。数据由站主核对汇总，命令不会登录 GSC、GA4 或商户后台，也不会启用第三方统计。只接受生产配置及相符的域名。每个区间使用一致的时区和部署版本。以下为字段示例，演示域名不可导入。

```json
{
  "host": "demo.example",
  "environment": "production",
  "revision": "实际部署标识",
  "liveFrom": "2026-12-01",
  "start": "2026-12-02",
  "end": "2026-12-08",
  "qaExcluded": true,
  "search": { "source": "GSC 导出记录", "impressions": 100, "clicks": 6 },
  "usage": { "source": "站点事件汇总", "event": "export_completed", "completedUsers": 3 },
  "paid": { "source": "商户订单核对记录", "mode": "live_customer", "customers": 1, "refundedOrders": 0 },
  "feedback": { "source": "匿名访谈汇总", "responses": 2, "finding": "用户需要保留原始顺序" }
}
```

只填有证据的分组，未知整组省略。使用搜索控制台的实际曝光与点击、完成任务的去重人数、客户实付人数与退款单量。排除内部 QA、模拟、沙盒及正式自测。下载发起不能冒充文件已保存。不要写用户输入、私有链接、邮箱、原始订单或任何密钥。相同版本与时间区间可以补充新分组，重复导入不累计，冲突值拒绝覆盖。周报列最近一组记录，不把重叠区间相加。建议上线后第 7 天和第 28 天分别复盘。

## 广告反馈

在 sites:feedback 输入中增加 `"ads":{"provider":"adsense","source":"已核对的平台汇总","impressions":123,"revenueMicros":450000,"currency":"USD"}`。示意数值为 0.45 美元。支持 adsense、adsterra。没有平台证据就省略本组。

对已存在的静态站先查看 sync:plan 的 modules 和 manualReview。payments、one-time、ads 随模板版本登记。已有站手工核对 package.json、锁和 scripts/operations.mjs 构建步骤。与新生成的临时站对照业务页和样式。备份后逐站应用，重新冻结安装并验收。不要把业务文件整体覆盖到旧站。

## 原型接续与只读登记

生成器不覆盖已有站点。外部工程要求 package.json。以下命令默认只预演。核对后逐条加 `--apply` 才写入母工程的 `docs/internal/maintenance/sites/`。不写目标站，亦不删除原型目录。

```sh
pnpm sites:adopt --target ../existing-app --host demo.tools --environment production --revision 1234567 --manifest ../release.sha256
pnpm sites:promote --target ../old-prototype --to ../existing-app
pnpm sites:archive --target ../retired-site
pnpm sites:status
```

- `adopt` 登记外部工程的域名、环境、版本、源码路径与摘要。未指定环境时为 preview。清单可选，格式为每行 SHA-256、两个空格及站内相对路径。缺文件、重复、多出文件或摘要不一致都拒绝登记。未提供清单时不声称版本已核对。识别 Next、OpenNext、Wrangler 和 SQL 迁移。排除 AGENTS.md、隐藏目录、凭证、数据库文件、依赖与构建目录。范围见 `ux-evidence.mjs`。手写项目需另核自定义目录。外部项目不参与模板覆盖式更新。
- `promote` 给已登记的原型关联目标，再归档原型。目标须为已识别的新站或已接管站。只写原型记录，原型源码已移走也可接续。`archive` 只归档，不关联。都不转移商业数据或停止进程。保留原始计时和观测记录，不将旧证据当作新站验收。归档路径不能重复登记。
- `sites:status` 默认隐藏归档，目标的 previous 显示来源。外部项目的 custom 列出相对登记基线的变化。外部项目使用自身的构建与发布证据。已具备生产证据的站点可继续使用 `sites:feedback`。
