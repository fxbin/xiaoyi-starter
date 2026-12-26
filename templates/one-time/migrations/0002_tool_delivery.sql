-- [INPUT]: 0001_payments.sql 的订单与回调表。
-- [OUTPUT]: 为匿名工具订单绑定领取凭据、商品与外部付款。
-- [POS]: 仅用于一次性工具站。按迁移序号执行一次。
-- [PROTOCOL]: Update this header on change, then check AGENTS.md
ALTER TABLE payment_orders ADD COLUMN buyer_hash TEXT;
ALTER TABLE payment_orders ADD COLUMN product_id TEXT;
ALTER TABLE payment_orders ADD COLUMN store_id TEXT;
ALTER TABLE payment_orders ADD COLUMN checkout_url TEXT;
ALTER TABLE payment_orders ADD COLUMN payment_id TEXT;
CREATE UNIQUE INDEX tool_active ON payment_orders(channel, store_id, plan_id, buyer_hash)
  WHERE buyer_hash IS NOT NULL AND status IN ('pending','paid');
CREATE UNIQUE INDEX tool_payment ON payment_orders(environment, store_id, payment_id)
  WHERE payment_id IS NOT NULL;
CREATE INDEX tool_session ON payment_orders(environment, store_id, session_id);
CREATE TABLE tool_refunds (
  environment TEXT NOT NULL,
  store_id TEXT NOT NULL,
  payment_id TEXT NOT NULL,
  PRIMARY KEY(environment, store_id, payment_id)
);
