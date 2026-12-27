# XiaoYi SaaS 运维与升级手册（基于 A7s Builder v1.8.0 Commerce）

本项目由 `xiaoyi-starter`（**方案 A**）编排 **官方 A7s Builder v1.8.0**（commit `88de6702858e4d7497622851ee4fbb059d715b75`）生成，并以**站点叠加层（XiaoYi Overlay）**补充品牌图、GEO 核查、IndexNow、`motion.css` 与内部文档隔离规则。

## 1. 为什么直接复用 A7s `modules/commerce`？

- **15 个不可变生产迁移（`commerce/migrations/0001_identity.sql` .. `0015_payment_settlement.sql`）**：覆盖账号认证、Google One Tap / OIDC、订阅与积分账本、并发防超扣、兑换码、发票、工单、拒付争议冻结、退款回收与结算证据。
- **三支付渠道原生支持**：**Waffo Pancake**、**Dodo Payments**、**Stripe**，内置 `sandbox-waffo` / `sandbox-dodo` / `sandbox-stripe` Playwright 沙盒测试。
- **严禁直接改动 `commerce/migrations/*` 与 `starter.json`**：每次升级先查看官方预演和手动合并项。

## 2. 支付优先级与四态收入隔离

1. **首选支付**：**Waffo Pancake**（从 `commerce/setup.zh-CN.md` 与 [官方 AI 集成文档](https://docs.waffo.ai/zh/integrate/ai-integration) 开始）。
2. **备选支付**：**Dodo Payments**（用户明确选用时使用，参考 [官方 AI 代码代理文档](https://docs.dodopayments.com/cn/developer-resources/build-with-ai-coding-agents)）。
3. **四态严格分开记录**：`simulation` / `sandbox` / `live_self_test` / `live_customer`（只有 `live_customer` 计入真实客户收入）。
4. **密钥边界**：所有私钥与 Webhook 密钥只放 `.dev.vars`（已加入 `.gitignore`）或 Cloudflare Secrets，严禁提交进 Git。

## 受保护的预览与本地模拟

预览和非公开站的 site.config.json 应设 testProtection 为 true，seo.siteUrl 为空。首页应返回 noindex，robots.txt 禁止全站抓取。预览不生成 IndexNow 密钥。pnpm xiaoyi:check 会对比站点配置与 xiaoyi.overlay.json。禁止抓取不能代替登录保护。

A7s 在此模式下跳过 Commerce 自动建库与账号初始化。本地 Worker 可能提示缺少 VERSION_READ_TOKEN。页面预览无需真实商户密钥。若需模拟交易，另用仅绑定回环地址的独立本地副本，按上游 commerce/local.mjs 要求运行。不要把取消保护的模拟副本部署到预览域名。

正式开放收录前先核对业务首页、价格和入口，确认站点域名和收录意图。用正式配置在空目录生成对照，核对站点与叠加清单，按站保留唯一的验证文件。不要覆盖业务代码。正式发布和真实交易均须单独授权。

### Commerce 浏览器测试

首次运行先确认 Playwright 对应的 Chromium 已就绪。生成器会在 tests/e2e-commerce/vite.e2e.config.ts 中对模拟模式单独关闭 runWorkerFirst，让 Vite 返回客户端模块。此项不修改应用 Worker、沙盒环境或测试断言。A7s v1.8.0 同版本升级预演会列出这一个手动合并项。核对合并结果并重跑模拟测试。模拟测试通过不能证明真实商户完成了收款或发放权益。

## 3. 日常开发与检查命令

```sh
pnpm install
pnpm typecheck          # 生成路由树 + TypeScript 严格校验
pnpm security:scan      # A7s 确定性安全与迁移哈希扫描
pnpm xiaoyi:check       # 校验 15 迁移、PNG OG/图标、.gitignore 与 IndexNow Key
pnpm test:core          # A7s 运行时安全基线测试
pnpm test:e2e:commerce:mock  # Commerce mock 契约测试
pnpm dev                # 本地 Cloudflare Workers + D1 全栈开发预览
pnpm build              # cf build 生产构建
pnpm verify:live -- --dry-run   # 生产冒烟校验预演（preview 自动跳过）
pnpm seo:indexnow -- --dry-run  # IndexNow 提交预演（preview/noindex 自动跳过）
```

## 4. 上游安全升级（不要用 `xiaoyi-starter sync:site`）

本站 `starter.json` 的 `generator` 为 `"a7s-builder"`。升级 SaaS 核心时，请使用 **A7s Builder 官方 3 命令升级流**（详见上游 `UPGRADING.md`）：

1. 预演审查：`node <a7s-builder>/scripts/upgrade.mjs --target . --plan`
2. 应用安全文件：`node <a7s-builder>/scripts/upgrade.mjs --target . --apply-safe`
3. 数据库迁移核对（授权后执行 `0015` 写入暂停与 D1 Time Travel 恢复点校验）：`--migrate` → `--verify`

## XiaoYi 自有文件

在母工程运行 `pnpm overlay:plan --target <本站路径>`，复核清单后运行 `pnpm overlay:sync --target <本站路径> --apply`。此入口只更新叠加层白名单。旧站无基线时，保留本地差异，手动对齐后再运行同步以记录基线。A7s 核心、测试配置、品牌、支付与数据库保持独立。手工合并后重新执行上述本地检查。

## 5. 隐私与文档规则

- 内部调研、复盘和运营笔记请放 `docs/internal/`（已写入 `.gitignore`，绝不提交进 Git）。
- 未经明确授权，不执行远程建库、真实部署、真实收款或正式 IndexNow 提交。

## 首页归属

生成时只替换 src/routes/index.tsx 的占位组件引用，保留 SEO 和保护逻辑。src/ProductHome.tsx、src/product-home.css 与 src/product-home.json 归站主维护。公开文案不能包含密钥。上游升级时保留业务首页。演示配置 saas.demo=quote 提供本地报价与打印。其他站点替换产品展示、定价、文案与业务工作台。账户、工单和计费沿用 A7s。

正式验收时传入 `pnpm verify:live --revision=<完整提交SHA>`，由站主的部署流程提供对应的 `/revision.txt`。SaaS 只核对版本端点和页面健康，不替换上游 HTML。若只需健康检查可用 `--health-only`。未提供版本端点时不可认定线上版本一致。
