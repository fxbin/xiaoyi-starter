# 匿名买断工具

示例保留免费 TXT 导出。一次性购买解锁打印版 HTML，不续费、不建账号。价格与商品名称在 site.config.json 的 payments.plans 中。当前 Worker 限一个 USD 单品。替换业务时同时调整 scripts/one-time.mjs、scripts/tool-pass.js 和 src/server/one-time.ts 的私有交付内容。

## 本机预览

执行 pnpm install --frozen-lockfile、pnpm build、pnpm payment:preview。只有该命令在回环地址启用模拟付款和退款，重启即清空测试库。普通静态预览没有结账后端。pnpm test 校验签名、重复通知、退款先到和身份隔离。浏览器仅保存随机领取码。换设备前保存领取码。泄露者可领取，请勿公开。丢失后无法自动恢复。

## 商户测试

参照 [Waffo 官方文档](https://docs.waffo.ai/zh/integrate/ai-integration)。先核对一次性商品、金额和 USD 定价。可运行 pnpm waffo:setup -- --dry-run。真实创建和部署需另行授权。

- 复制 wrangler.example.jsonc 为单站配置，绑定独立测试 D1，按序应用 migrations 中 0001、0002。使用 nodejs_compat 和 ASSETS，确保 /api/* 优先经过 src/server/pass-worker.ts。仅上传静态页面不能交付付费产品。
- PAYMENT_ORIGIN 填测试站 HTTPS 源，不带路径和末尾斜杠。PAYMENT_CHANNEL=sandbox，WAFFO_ENV=test。Worker 配置 WAFFO_MERCHANT_ID、WAFFO_STORE_ID、WAFFO_PRODUCT_ID。WAFFO_PRIVATE_KEY 只放受限本机配置或 Worker Secrets。可按商户配置 WAFFO_WEBHOOK_PUBLIC_KEY。
- 订阅 /api/webhooks/waffo 的 order.completed、checkout.expired、refund.succeeded。成功回跳不授予权限。全额退款撤销后续领取，已存文件仍可打开。部分退款、失败回调、价格不符和长期未决订单需人工核对。
- 测试重复下单、订单恢复、到账后领取、退款及重复回调。正式站另建生产库，使用 dist-live、production、相符的域名和 WAFFO_ENV=prod。先设 live_self_test，通过后再设 live_customer。不要在自测期间对外销售。商户生产交易和交付须另验。

## 上线核对与异常订单

在普通预览确认结账禁用。在 payment:preview 检查购买、保存凭证、清空页面、恢复和退款。领取凭证属于敏感文件。工具内容不写入浏览器持久存储。刷新后需重新输入。核对 /api/pass/health 的通道和数据库结构。它不能证明商户密钥和回调可用。

下列只读查询按当下状态汇总美元单品。firstIssuedAt 表示服务器首次发放版式，无法确认用户已存盘。历史未记录发放时间的订单需要单独复核。

```sql
SELECT status, COUNT(*) AS orders, SUM(amount_cents) AS list_cents,
       SUM(CASE WHEN status='paid' AND json_extract(metadata_json,'$.firstIssuedAt') IS NULL THEN 1 ELSE 0 END) AS review_delivery,
       SUM(CASE WHEN status='pending' AND datetime(created_at)<datetime('now','-1 hour') THEN 1 ELSE 0 END) AS review_pending
FROM payment_orders WHERE channel='live_customer' AND environment='prod'
GROUP BY status;
```

订单标价不等同于商户净入账。按商户账单核对实际结算与退款。
