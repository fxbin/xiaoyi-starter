<!--
[INPUT]: 建站配置、预设、能力注册表、组合装配器和站内验收。
[OUTPUT]: 说明组合入口、依赖、兼容范围与实际交付边界。
[POS]: 给母工程维护者和建站者使用。生成站另有接口手册。
[PROTOCOL]: Update this header on change, then check AGENTS.md
-->
# 按能力组合新站

在[完整工具示例](../examples/composed-tool.json)中，匿名用户可以买断和升级。服务端可以按主体存记录和文件。浏览器可以导入 CSV、XLSX，导出 PDF、XLSX。站主还可用 SEO 选题卡和同意后的事件统计。[独立授权示例](../examples/composed-access.json)不含支付，适合试用授权和私有文件。

先在母工程执行以下命令。预演不写目标目录，不安装依赖，未缓存上游时只列叠加计划。

```sh
pnpm install --frozen-lockfile
pnpm create:site --config examples/composed-tool.json --target ../demo-composed --plan
pnpm create:site --config examples/composed-tool.json --target ../demo-composed
cd ../demo-composed
pnpm install --frozen-lockfile
pnpm capabilities:install
pnpm verify:capabilities
```

无 commerce-server 目录时跳过 capabilities:install。Playwright 需要可用的 Chrome 或 Chromium。完整环境、服务端 API 及部署绑定见[站内手册](../templates/capabilities/guide.md)。

## 预设与职责

| preset | 默认任务和依赖 | 自定义入口 |
|---|---|---|
| lite | 目录、搜索、技术 SEO | directory、dataSource |
| wiki | Markdown、索引、技术 SEO | wiki，按需 game 或 farm |
| tool | 浏览器文本工作台、技术 SEO | tool，按需 image 或 custom |
| app | 匿名分享、D1、技术 SEO | app.pages 与任务断言 |
| saas | A7s、账户、D1、技术 SEO | saas、a7s.modules |

预设配置可仅写 preset 和 capabilities 进行预览。生产需补齐 brand、site、seo、公开域名和产品隐私说明。theme.preset 是外观选项。CLI 的 --preset、--template 与 JSON 中的站型必须一致。旧 template 配置沿用原路径。新增 capabilities 后会进入组合校验，旧 payments、--with-payments、features.login、features.payments 的启用值须改用对应的能力声明。

## 组合约束

- 支持 auth、storage、entitlements、commerce、files、seo、analytics、ads。用 true 或对象启用，用 false 或仅含 enabled=false 的对象关闭。未知字段、重复声明与无法满足的依赖在写入前拒绝。
- storage.database 可选 d1，storage.objects 可选 r2。只选 R2 可以单独使用。auth 需要 D1。entitlements 需要身份。无身份配置时，独立授权补匿名身份。commerce 默认账户模式，强制实时权益校验。选匿名购买须设置 auth.mode 或 commerce.identity 为 anonymous。
- 只需要登录时用 auth.mode=account。复用 A7s 的身份与账户模块，关闭结账。SaaS 显式关闭 commerce 且未另选账户时，生成无 Commerce 的上游内核。旧 SaaS 默认组合不变。匿名模式不支持积分和订阅。复杂支付约束见[支付指南](../templates/commerce/guide.md)。
- files.import 可选 csv、xlsx。files.export 可选 csv、xlsx、pdf。只编译选中格式，需使用时再加载。导出功能独立于商业授权。私有下载需产品后端逐次验权。
- seo 默认开启，允许 aiCrawlers、indexNow.enabled。关闭时保留页面必需的元数据，强制 noindex。analytics 仅接受 revision，默认 v1。ads 限目录和 Wiki，与支付互斥。
- App 分享示例与图片创作示例保留原任务和英文界面。App 内置作品库与通用数据表分开。站主决定是否关联现有作品，不从客户端的作品编号推断付费主体。

## 维护入口

1. [注册表](../scripts/lib/capabilities.mjs) 解析依赖，记录每一项的显式、默认或依赖来源。
2. [装配器](../scripts/lib/assemble.mjs) 生成能力清单、接口和分项验收命令。轻量站与 SaaS 共用。需要身份或支付的站点再调用锁定的 A7s 适配器。
3. [生成器](../scripts/lib/generator.mjs) 保留各站型的路由、布局、内容和依赖锁。品牌、商品、定价、业务流程、数据字段与正式凭证均在独立项目维护。
4. [自动检查](../scripts/tests/capabilities.test.mjs) 守住配置和输出边界。交付时分别记录预演、生成、浏览器、实际商户和生产部署的证据。禁止将本机模拟写成真实成交。

已有站点不自动迁库。同步只覆盖原先纳入共享层的文件。替换组合前，先在空目录生成并比较 capabilities.json、应用迁移、服务端接口和收银台路由。
