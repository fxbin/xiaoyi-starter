<!--
[INPUT]: 站内 capabilities.json、应用模块与本机验收命令。
[OUTPUT]: 提供接口、环境绑定、隐私边界和交付检查。
[POS]: 从母工程下发到 docs/capabilities.md。产品负责路由和业务授权。
[PROTOCOL]: Update this header on change, then check AGENTS.md
-->
# 站内能力接入

从项目根目录读取 `capabilities.json`。enabled 是实际配置。nodes 记录依赖和来源。artifacts 列出新增的通用文件。commands 只列本地检查。嵌套后端另查 commerce-server/xiaoyi.overlay.json。

## 先验证本机

1. 安装 Node 24 和 pnpm。执行 `pnpm install --frozen-lockfile`。带 commerce-server 的站点再执行 `pnpm capabilities:install`。
2. 文件测试默认使用本机 Chrome。可用 XY_BROWSER 指定 Playwright 浏览器通道。支付浏览器测试使用匹配的 Chromium。已有缓存时设置 PLAYWRIGHT_BROWSERS_PATH。只装有 Chrome 时设置 STUDIO_TEST_CHROME=true。
3. 执行 `pnpm capabilities:check`，检查清单和所选模块。再运行 `pnpm verify:capabilities`，串行执行前端和后端的组合验收。模拟收银台只连接本机。查看退出码和各项结果。
4. 上线前逐项确认商户目录、域名、用户同意、数据保留、生产绑定及实际交付。站点必须自行实现产品界面和业务端点。安装能力不会自动保存输入或开放下载。

## 存储、身份和权益

`integrations/services.mjs` 只供服务端导入。将 integrations/capabilities.sql 应用到站点的 CAP_DB。需要 R2 时绑定非公开 CAP_OBJECTS。两者独立于 App 示例的 DB、支付 COMMERCE_DB 和统计 METRICS。未选择数据库时不应用数据库脚本。只使用服务端确认的主体，不信任查询参数中的 owner。

```js
import { services } from './integrations/services.mjs'
const api = services(env)
```

**无登录的独立存储**使用 `api.forOwner(trustedOwner)`。只把服务端已验证的标识传给它。**独立匿名身份**使用以下接口。凭据只通过受保护的同源通道交付一次。默认 30 天有效。限流、恢复方式和删除策略由站点按业务确定。

```js
const { owner, secret } = await api.issue()
const scope = await api.resume(secret)
await scope.records.put('draft', { status: 'draft' })
const draft = await scope.records.get('draft')
await api.revoke(secret)
```

每个请求重新取得 scope。records 支持 get、put、remove，单条 JSON 最多 64 KiB。objects 使用相同方法读写 Uint8Array，单个对象最多 8 MiB。键限 1 至 128 个英文字母、数字、下划线、点或连字符，不能以点开头。数据按主体隔离。

**登录或支付项目**使用服务端适配器。独立轻量站在 commerce-server 内的路由调用，SaaS 留在根目录。把原始 Request 与 A7s 已解析的环境传给 src/commerce/xy-access.ts 的 serverIdentity。只支持同源 POST。账户请求带登录会话和 X-Account-Scope。匿名支付用 project 和 recovery。业务路由须先限流。不要在浏览器、日志或 URL 中保存恢复凭据。

```js
const scope = await api.fromVerifiedSession(
  () => serverIdentity(request, commerceEnv, credentials)
)
if (!await scope.allowed('download')) return new Response(null, { status: 403 })
```

只在声明 entitlements 后调用 allowed。独立授权由可信后台执行 `api.grant(owner, name, expires)` 和 `api.withdraw(owner, name)`。expires 为 Unix 秒。付费权益直接读当前 A7s 账本。支付模式没有手工授予接口。下载、导出和私有内容每次交付前都应复查。

轻量站将认证及支付路径按同源转发到嵌套 Worker。账户模式还要接入账户页面、登录页及其资源。仅启用账户时仍复用 A7s 身份模块，结账路由已关闭。匿名支付入口为 /api/commerce/project。支付细节见后端 docs/commerce.md。预览模式保持 testProtection。

## 文件

在需要时从浏览器动态导入 `/xy-files.mjs`。只使用清单中选定的格式。不要把公开的本机处理模块作为付费访问控制。

```js
const { importRows, exportRows } = await import('/xy-files.mjs')
const rows = await importRows(file)
const blob = await exportRows('xlsx', rows)
```

导入 UTF-8 CSV 和标准 XLSX 第一张工作表。只读取原始值或已有公式缓存，不计算公式。支持导出 CSV、纯文本单表 XLSX 和本机字体渲染的图片型 PDF。不能保留 Excel 样式、公式、日期格式或宏。PDF 没有可搜索文字层。CSV 导出防止公式执行。输入文件不超过 4 MiB，最多 5000 行、128 列、5 万个单元格、100 万字符。PDF 不超过 64 页。库与许可文件一起交付，不依赖 CDN。

## SEO、GEO 和统计

启用 seo 后，用 `pnpm seo:task new <slug>` 创建内部选题卡。填写用户、问题、输入、交付物、证据、决策、URL、本地文件、验收方法与复测方式。决策填 edit、feature、file 或 page。先验证现有入口能否补齐交付。用 `pnpm seo:task check <slug>` 查缺项、同题多路由及产物存在性。脚本不评判事实可靠性。发布后另行核实搜索曝光、AI 引用和用户任务完成率。关闭 seo 后保留基础元数据并禁止收录。

统计使用 scripts/metrics.sql 和 scripts/outcome-worker.mjs。为站点绑定独立 METRICS、SITE_ORIGIN、REVISION 和 CHANNEL。只计入 production 环境的白名单事件。静态站沿用 integrations/consent.js 同意机制。自定义页面和 SaaS 可在同意后动态导入 /xy-analytics.mjs，调用 record('page_view', {consent, production, origin})。origin 应取已核实的生产来源。避免同时接入两套前端上报。不把点击作为收入证据。

## 维护

迁移旧站先在空目录预演，再比较接口、数据归属和绑定。母工程不会替换已有数据库或路由。能力清单、服务、业务代码和已编译的文件模块应成组审查。上游升级时重新核对 A7s 入口、授权适配器、迁移以及所有组合测试。
