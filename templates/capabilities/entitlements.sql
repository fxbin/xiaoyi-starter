-- [INPUT]: 站主授予的权益和到期秒数。
-- [OUTPUT]: 按主体核验的授权表。
-- [POS]: 只用于没有支付账本的站点。
-- [PROTOCOL]: Update this header on change, then check AGENTS.md
CREATE TABLE IF NOT EXISTS xy_grants(owner TEXT NOT NULL,name TEXT NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(owner,name));
