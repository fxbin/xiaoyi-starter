<!--
[INPUT]: 新站的 xy-policy.ts、Commerce 目录和应用迁移。
[OUTPUT]: 本地验收、同源路由、购买、交付与对账流程。
[POS]: 生成到 docs/commerce.md。业务与凭证由站主维护。
[PROTOCOL]: Update this header on change, then check AGENTS.md
-->
# 站内 Commerce 使用指南

从包含 `app-migrations/` 的目录运行以下命令。SaaS 使用站点根目录。轻量站进入同仓库的 `commerce-server/`。两者都使用本站自己的 A7s Commerce、D1 和渠道配置。无需启动 MonetPlane。

## 本机验收

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test:commerce
pnpm test:xy-commerce
pnpm test:e2e:commerce:mock
pnpm security:scan
```

浏览器测试需要匹配 Playwright 的 Chromium。装好后可用 PLAYWRIGHT_BROWSERS_PATH 指向本机缓存。测试通过隔离的本机 D1、虚构商品及模拟收银台验证回调。测试入口的固定匿名策略只在回环模拟服务器生效。站点策略由 Worker 入口传入。预览站保留 testProtection，禁止用正式商户调试。

## 接入站点

1. 核对 `src/commerce/xy-policy.ts`。它是生成后站内的开关来源。账户模式使用 `/account`、登录和原生账本。匿名模式访问 [项目购买页](/api/commerce/project)。匿名恢复码由项目编号和密钥组成，只显示在当前页面。恢复时完整粘贴编号、分隔点和密钥。持有者可恢复权益。下单结果不确定时，页面移除旧报价。如遇限流，按页面提示等待。先重新查权并核对订单，避免重复支付。丢失后须人工核对支付凭证。
2. 轻量站照常构建前端。将同一域名的 `/api/commerce/*` 路由给本站 Commerce Worker。在导航或需要付费的位置链接购买页。账户模式还需路由 A7s 账户、登录、管理路径及其静态资源。保留原始 Host、Origin、请求体、签名头和 Cookie。按站点资产冲突检查路由。禁止把后端目录放进前端 dist。只发布静态资源不能收款。
3. 按 `commerce/setup.zh-CN.md` 配置 D1 和站点来源。测试库与正式库分开。先应用上游 0001 至 0015，再应用 `app-migrations/0001_xy_commerce.sql`，后者使用 app_migrations 表。核实 starter_environment 绑定的来源和模式。域名、商户与渠道 Webhook 逐站核验。
4. 用独立商户商品替换 `commerce/catalog.example.json` 中的虚构引用。目录通过 A7s 的 COMMERCE_CATALOG 提供，示例不会自动上线。私钥、Webhook 密钥使用本机受限配置或 Worker Secrets。不要写入站点 JSON、代码和构建产物。
5. 按产品定义交付。每次交付都在服务端复查权益。账户模式沿用 A7s 的 resolveAccount、requireCurrentScope 和 entitlements。匿名模式在通过同源、限流和 bindEnvironment 校验后，调用 xy-project.ts 的 projectContext(db, project, recovery)，再调用 entitlements(db, context)。用 context.accountId 限制本站数据归属。匿名项目与实际作品的关联由产品自行定义。前端成功页、订单编号、金额、截图和点击事件均不能授权。

## 可选能力

| 选项 | 行为 |
| --- | --- |
| identity | account 使用 A7s 登录与所有者权限。anonymous 每项目独立购买，仅支持一次性功能 |
| providers / primaryProvider | 默认仅 waffo。明确列入 dodo 或 stripe 才能选择它们。商品指定 provider 时锁定该渠道 |
| oneTime / subscriptions / credits | 分别开放买断、订阅、积分。积分包同时要求 oneTime 和 credits。含积分的订阅同时要求 subscriptions 和 credits |
| entitlements | 必须开启。开关不删除历史账本、退款和争议处理 |
| upgrades | 只支持一次性功能间一级补差，需要 oneTime。使用独立差价商品 |

同源 POST 发送 application/json。匿名 `/api/commerce/project/create` 接收空对象。用返回的 project 和 recovery 请求 `/api/commerce/project/restore`，读取 features 和 products。向 `/api/commerce/project/checkout` 额外传 sku 和 key。key 使用 crypto.randomUUID()，同次重试沿用原值。账户模式继续向 `/api/commerce/checkout` 传 sku、key 和原生 X-Account-Scope。浏览器不得记录恢复码、请求体或收银台 URL。

补差示例中 basic、pro 和 upgrade.basic.pro 对应 500、1200、700 个最小货币单位。原商品和目标 SKU 不含点。差价商品使用目标 feature，三者同币种、无折扣。后端校验已付原单、同一购买主体、原价、差额和争议状态。持有原单时屏蔽全价目标。升级退款后保留原权益。原单退款或被有效争议冻结时，依赖它的升级也停止授权。单独核查差价单并按渠道政策处理退款。

## 渠道与对账

- 主渠道未配置、禁止新单、无商品映射或处于 60 秒冷却时，后续购买按允许顺序切换。已有买断复用同主体、同权益的有效会话。渠道超时后旧购买保持锁定。积分按请求键区分多次购买，订阅另由 A7s 订阅组约束。
- 先查 app_checkout_review。25 分钟后停止复用链接。时间经过无法证明渠道已关单。核对渠道已取消或失效、无扣款、无待处理回调后，才按唯一 request_key 在 app_intents.closed_reason 记录工单号与结论，释放该占位。保留订单和回调。下一次购买使用新键。已全额退回的买断可用新键重新购买。
- 正式自测前，创建专用项目或专用账户。由数据库操作员用参数化语句 `INSERT INTO app_test_accounts(account_id) VALUES (?)` 登记其编号。不要标记真实客户。订单在下单时固定分类。客户端无法自行选择分类。自测照常发生真实费用和退款风险。
- 客户漏斗读取 app_customer_orders。按币种核算客户实收时查 app_customer_charges，结合退款、税费、渠道结算与争议记录复核。app_order_audit 保留 sandbox、self_test、customer 和 unclassified。A7s 管理后台仍展示全量流水，不能直接作为净收入报表。

## 升级

检查 xiaoyi.overlay.json 的 overlayFiles。先预演上游升级，人工合并 src/commerce 下的 entry.ts、worker.ts、billing/entitlements.ts，以及 tests/e2e-commerce 的 start-server.mjs 和 mock-entry.ts。核实策略注入、可售目录、补差原单保护与测试迁移。站主保留目录、凭证及业务交付。旧站不会被静态同步自动改库。升级后重新运行全部本地验收，再单独验证商户沙箱、路由和一次真实交付。
