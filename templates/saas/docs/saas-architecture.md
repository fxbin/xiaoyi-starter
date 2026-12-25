# SaaS 模板架构与运维说明

本工程由 `xiaoyi-starter`（`--template saas`）生成，采用「**公开静态页 + 私有应用壳 + Worker API + 可移植 SQL 迁移**」结构。

## 1. 路由与索引边界

| 路由 | 渲染方式 | 收录策略 |
| --- | --- | --- |
| `/`、`/pricing/`、`/privacy/`、`/terms/` | 纯静态 HTML（0 KB JS） | 生产可收录（`index, follow`），写入 `sitemap.xml` |
| `/login/`、`/app/` | React 19 + Base UI 工作台 | **始终 `noindex, nofollow`**，不进 `sitemap.xml`，`robots.txt` `Disallow` |
| `/api/*` | Cloudflare Worker / 本地 `dev-server.mjs` | `robots.txt` `Disallow: /api/` |

## 2. 本地全栈运行

```sh
pnpm install
pnpm build
pnpm dev:server       # 在本地同时提供静态页面与 /api/*（含零网络模拟支付回调）
```

本地 `dev:server` 默认使用内存仓库（`MemorySaasRepository`）与临时 RSA-2048 密钥，仅在非生产模式下开放 `POST /api/dev/simulate-payment`，方便在浏览器内完整验证「注册 → 赠送积分 → 运行任务扣费 → 模拟验签回调充值 → 刷新保持会话 → 退出登录」。

## 3. 生产数据库与支付接入

1. **数据库迁移（Cloudflare D1）**：
   - `migrations/0001_payments.sql`（订单、Webhook 去重、目录映射）
   - `migrations/0002_saas_core.sql`（用户、哈希会话、幂等积分账本、异步任务）
   - `D1SaasRepository` 全部多步写操作使用 `db.batch([...])` 原子提交，兼容 D1 规范。
2. **密钥管理**：
   - 复制 `.dev.vars.example` 为 `.dev.vars`（已在 `.gitignore` 中，禁止提交）。
   - Waffo Pancake（默认）：`WAFFO_MERCHANT_ID`、`WAFFO_PRIVATE_KEY`、`WAFFO_STORE_ID`、`WAFFO_WEBHOOK_PUBLIC_KEY`、`WAFFO_ENV=test|prod`。
   - Dodo Payments（备选）：`DODO_API_KEY`、`DODO_WEBHOOK_SECRET`、`DODO_ENV=test|live`。
3. **四态收入隔离**：
   - 所有订单强制带 `channel`：`simulation` / `sandbox` / `live_self_test` / `live_customer`。
   - 只有 `live_customer` 可计入真实客户收入。
