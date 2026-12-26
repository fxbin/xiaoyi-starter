-- [INPUT]: 独立统计库。
-- [OUTPUT]: 按部署版本和 UTC 日期累计动作次数。
-- [POS]: 仅供 outcome-worker.mjs 使用。与订单迁移隔离。
-- [PROTOCOL]: Update this header on change, then check AGENTS.md
CREATE TABLE IF NOT EXISTS outcomes (
  day TEXT NOT NULL,
  revision TEXT NOT NULL,
  event TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (day, revision, event)
);
