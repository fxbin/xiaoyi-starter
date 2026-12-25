-- Portable payment schema for XiaoYi Starter opt-in payments kit (Waffo Pancake / Dodo Payments).
-- Compatible with PostgreSQL (Neon) and SQLite/D1 with minor timestamp/type adjustments.
-- Strictly separates the 4 payment channels so tests never pollute customer revenue.

CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('waffo', 'dodo')),
  channel TEXT NOT NULL CHECK (channel IN ('simulation', 'sandbox', 'live_self_test', 'live_customer')),
  environment TEXT NOT NULL CHECK (environment IN ('test', 'prod')),
  plan_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  session_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('waffo', 'dodo')),
  store_id TEXT NOT NULL,
  environment TEXT NOT NULL CHECK (environment IN ('test', 'prod')),
  event_type TEXT NOT NULL,
  event_id TEXT NOT NULL,
  order_id TEXT,
  payload_json TEXT NOT NULL,
  received_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_events_dedupe
  ON webhook_events(provider, store_id, environment, event_type, event_id);

CREATE TABLE IF NOT EXISTS payment_catalog (
  provider TEXT NOT NULL CHECK (provider IN ('waffo', 'dodo')),
  environment TEXT NOT NULL CHECK (environment IN ('test', 'prod')),
  merchant_id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  product_ids_json TEXT NOT NULL,
  webhook_id TEXT,
  webhook_url TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (provider, environment, merchant_id)
);
