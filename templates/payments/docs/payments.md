# 支付模块接入与四态上线指南（可选启用）

本项目已按需启用 **XiaoYi Starter 支付套件**，默认关闭重型后台，仅提供零泄漏的服务端结账与 Webhook 验签模块。

- **默认首选**：**Waffo Pancake**（[官方 AI 集成文档](https://docs.waffo.ai/zh/integrate/ai-integration)，使用 `@waffo/pancake-ts` 进行 RSA-SHA256 签名与 Webhook 验签）。
- **备选服务**：**Dodo Payments**（[官方 AI 代码代理文档](https://docs.dodopayments.com/cn/developer-resources/build-with-ai-coding-agents)，使用 `node:crypto` Standard Webhooks HMAC-SHA256 验签）。

## 1. 四态严格隔离（禁止混算客户收入）

| 状态 | 含义 | 是否计入客户收入 |
| --- | --- | --- |
| `simulation` | 本机零网络模拟订单 + 临时 RSA 密钥验签演练（`pnpm payment:simulate`） | 否 |
| `sandbox` | 商户测试环境（`MER_test_` / `test.dodopayments.com`）与官方测试卡联调 | 否 |
| `live_self_test` | 正式环境开发者小额自测订单 | 否 |
| `live_customer` | 真实海外客户实付订单 | **是（唯一口径）** |

数据库建表脚本 [migrations/0001_payments.sql](../migrations/0001_payments.sql) 与领域函数 `filterCustomerRevenueOrders` 均按这四态强约束。

## 2. 密钥安全红线

1. 将 `.dev.vars.example` 复制为 `.dev.vars`（已在 `.gitignore` 中）填写测试密钥；正式密钥只放在 Cloudflare Secrets 中。
2. 严禁把 `WAFFO_PRIVATE_KEY`、`MER_prod_`、`DODO_API_KEY`、`DODO_WEBHOOK_SECRET` 写进 `site.config.json`、前端组件或 Git 提交。
3. `pnpm deploy:check` 与 `pnpm deploy:check:live` 会自动扫描打包产物 `dist/`、`dist-live/`，拦截误泄进前端的支付密钥标识。

## 3. 标准上线流程（按顺序推进）

1. **本地无网络模拟（已完成验证）**：
   ```sh
   pnpm payment:simulate
   ```
2. **预演 Waffo 商品与 Webhook 配置（零网络）**：
   ```sh
   pnpm waffo:setup -- --dry-run
   ```
3. **沙盒联调（获得商户 `MER_test_` 凭证后）**：执行 `pnpm waffo:setup`，配置公网 HTTPS 回调端点 `/api/webhooks/waffo`，用测试卡走通支付、回调入账、重放幂等与退款。
4. **正式环境自测（`live_self_test`）与客户实付（`live_customer`）**：切换 `WAFFO_ENV=prod` 与 `MER_prod_` 凭证，确保数据库独立隔离并监控 `webhook_events` 失败重试。
