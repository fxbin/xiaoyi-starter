-- [INPUT]: 独立 D1 绑定 CAP_DB。
-- [OUTPUT]: 站点内按主体和键保存 JSON。
-- [POS]: 业务数据只在产品库，独立于支付流水。
-- [PROTOCOL]: Update this header on change, then check AGENTS.md
CREATE TABLE IF NOT EXISTS xy_records(owner TEXT NOT NULL,name TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(owner,name));
