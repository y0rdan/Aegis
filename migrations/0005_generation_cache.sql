-- Cache AI deck drafts by source hash. Additive only.
CREATE TABLE IF NOT EXISTS generation_cache (
  cache_key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS generation_cache_created_idx ON generation_cache(created_at);
