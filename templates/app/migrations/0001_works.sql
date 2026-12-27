-- [INPUT]: SQLite 或 D1 的 JSON 函数。
-- [OUTPUT]: 作品及最多四十条留言。三种随机凭证分别存摘要。
-- [POS]: 只供 App 使用，删除作品同时删除留言。
-- [PROTOCOL]: Update this header on change, then check AGENTS.md
CREATE TABLE IF NOT EXISTS works (
  viewer TEXT PRIMARY KEY NOT NULL,
  owner TEXT UNIQUE NOT NULL,
  guest TEXT UNIQUE,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  opens INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(notes)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
