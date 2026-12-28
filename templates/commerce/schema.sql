-- [INPUT]: A7s 0001..0015 账户、订单与结算账本。
-- [OUTPUT]: 项目恢复、下单占位、渠道冷却、自测分类与客户视图。
-- [POS]: 站点应用迁移。保留渠道和账本原始流水。
-- [PROTOCOL]: Update this header on change, then check AGENTS.md
CREATE TABLE app_projects (
  account_id TEXT PRIMARY KEY REFERENCES starter_accounts(id),
  recovery_hash TEXT NOT NULL UNIQUE,
  revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1))
);
CREATE TABLE app_test_accounts (
  account_id TEXT PRIMARY KEY REFERENCES starter_accounts(id),
  marked_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE app_intents (
  request_key TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES starter_accounts(id),
  buyer TEXT NOT NULL,
  slot TEXT NOT NULL,
  client_key TEXT NOT NULL,
  sku TEXT NOT NULL,
  provider TEXT NOT NULL,
  parent_id TEXT REFERENCES starter_orders(id),
  self_test INTEGER NOT NULL CHECK(self_test IN (0,1)),
  created INTEGER NOT NULL DEFAULT (unixepoch()),
  closed_reason TEXT CHECK(length(trim(closed_reason)) >= 8),
  UNIQUE(account_id,client_key)
);
CREATE UNIQUE INDEX app_open_slot ON app_intents(account_id,slot) WHERE closed_reason IS NULL;
CREATE TABLE app_channel_backoff (
  provider TEXT PRIMARY KEY,
  retry_after INTEGER NOT NULL
);
CREATE VIEW app_order_audit AS
SELECT o.id,o.account_id,o.environment,o.provider,o.sku,o.currency,o.minor_amount,o.status,o.created,
       i.parent_id, i.closed_reason,
       CASE WHEN i.self_test=1 THEN 'self_test' WHEN o.environment='test' THEN 'sandbox'
            WHEN i.self_test=0 THEN 'customer' ELSE 'unclassified' END AS audience
FROM starter_orders o LEFT JOIN app_intents i
 ON i.account_id=o.account_id AND i.request_key=o.request_key;
CREATE VIEW app_customer_orders AS SELECT * FROM app_order_audit WHERE audience='customer';
CREATE VIEW app_customer_charges AS
SELECT c.id,c.order_id,c.provider,c.currency,c.minor_amount,c.refunded,o.sku
 FROM starter_charges c JOIN app_customer_orders o ON o.id=c.order_id;

-- 超时、失败、未绑定以及原单已退的补差单需逐项核对。
CREATE VIEW app_checkout_review AS
SELECT i.request_key,i.provider,i.created,i.self_test,o.id,o.status,i.parent_id
FROM app_intents i LEFT JOIN starter_orders o ON o.account_id=i.account_id AND o.request_key=i.request_key
LEFT JOIN starter_orders parent ON parent.id=i.parent_id
WHERE i.closed_reason IS NULL AND (
  (i.created<=unixepoch()-1500 AND (o.id IS NULL OR o.status='open')) OR o.status='failed'
  OR (o.status='paid' AND EXISTS(SELECT 1 FROM starter_charges c WHERE c.order_id=parent.id AND c.refunded=1))
);
