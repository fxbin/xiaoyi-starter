# XiaoYi SaaS 运维与升级手册（基于 A7s Builder v1.8.0 Commerce）

本项目由 `xiaoyi-starter`（**方案 A**）编排 **官方 A7s Builder v1.8.0**（commit `88de6702858e4d7497622851ee4fbb059d715b75`）生成，并仅以**无侵入叠加层（XiaoYi Overlay）**补充品牌图、GEO 核查、IndexNow、`motion.css` 与内部文档隔离规则。

## 1. 为什么直接复用 A7s `modules/commerce`？

- **15 个不可变生产迁移（`commerce/migrations/0001_identity.sql` .. `0015_payment_settlement.sql`）**：覆盖账号认证、Google One Tap / OIDC、订阅与积分账本、并发防超扣、兑换码、发票、工单、拒付争议冻结、退款回收与结算证据。
- **三支付渠道原生支持**：**Waffo Pancake**、**Dodo Payments**、**Stripe**，内置 `sandbox-waffo` / `sandbox-dodo` / `sandbox-stripe` Playwright 沙盒测试。
- **严禁直接改动 `commerce/migrations/*` 与 `starter.json`**：保证以后仍可无痛运行官方 `A7s scripts/upgrade.mjs` 升级。

## 2. 支付优先级与四态收入隔离

1. **首选支付**：**Waffo Pancake**（从 `commerce/setup.zh-CN.md` 与 [官方 AI 集成文档](https://docs.waffo.ai/zh/integrate/ai-integration) 开始）。
2. **备选支付**：**Dodo Payments**（用户明确选用时使用，参考 [官方 AI 代码代理文档](https://docs.dodopayments.com/cn/developer-resources/build-with-ai-coding-agents)）。
3. **四态严格分开记录**：`simulation` / `sandbox` / `live_self_test` / `live_customer`（只有 `live_customer` 计入真实客户收入）。
4. **密钥边界**：所有私钥与 Webhook 密钥只放 `.dev.vars`（已加入 `.gitignore`）或 Cloudflare Secrets，严禁提交进 Git。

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

## 5. 隐私与文档规则

- 内部调研、复盘和运营笔记请放 `docs/internal/`（已写入 `.gitignore`，绝不提交进 Git）。
- 未经明确授权，不执行远程建库、真实部署、真实收款或正式 IndexNow 提交。
