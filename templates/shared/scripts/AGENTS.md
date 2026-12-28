# templates/shared/scripts/
> L2 | Parent: ../AGENTS.md

- asset-headers.ts asset-headers 配套资源
- brand-assets.mjs brand-assets 配套资源
- bundle-budget.mjs bundle-budget 配套资源
- check-site.mjs check-site 配套资源
- design-catalog.json design-catalog 配套资源
- design-compiler.mjs design-compiler 配套资源
- design-curated/ design-curated 模块
- design.mjs design 配套资源
- dev-ports.mjs dev-ports 配套资源
- generate-brand-assets.mjs generate-brand-assets 配套资源
- init-indexnow.mjs init-indexnow 配套资源
- og-fonts/ og-fonts 模块
- preview.mjs 回环预览按开关挂载本机作品或付款接口。
- submit-indexnow-core.mjs 提取站点地图链接并预演或提交收录。
- submit-indexnow.mjs submit-indexnow 配套资源
- verify-live.mjs 检查生产版本、索引、私有入口与服务健康。

- operations.mjs 保存预览指纹，生成许可入口并检查商业构建、支付策略接入和前后端隔离。
- consent-bridge.js 将站主偏好映射到广告和统计。
- outcomes.js 仅给许可后的生产流量发送事件名。
- outcome-worker.mjs 按版本和日期汇总事件。
- metrics.sql 初始化独立的统计库。
- ui-audit.mjs 核验标题与主操作的对比度、变量和遮挡。
- ux-evidence.mjs 提供含应用迁移与嵌套 Commerce 的站点输入摘要、预览指纹和任务评分。
- ux-check.mjs 执行隔离浏览器测试、游戏清单、季末收益、礼物反查、搜索遮挡、主题抽检和视觉基线比对。

- live-policy.mjs 区分通用与指定爬虫索引指令，核对部署版本。
- release.mjs 只读核对远端分支、构建标识和产物摘要。

[PROTOCOL]: Update this header on change, then check AGENTS.md
