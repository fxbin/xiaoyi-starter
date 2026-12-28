-- [INPUT]: 不带支付的匿名主体。
-- [OUTPUT]: 可撤销的凭证摘要和到期秒数。
-- [POS]: 支付项目改用上游项目授权。
-- [PROTOCOL]: Update this header on change, then check AGENTS.md
CREATE TABLE IF NOT EXISTS xy_sessions(fingerprint TEXT PRIMARY KEY,owner TEXT NOT NULL UNIQUE,expires INTEGER NOT NULL);
