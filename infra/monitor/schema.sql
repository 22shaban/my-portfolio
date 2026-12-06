-- Cloudflare D1 schema for the edge synthetic monitor.
--
-- Initialise the remote database once after `terraform apply`:
--   cd infra/monitor
--   npx wrangler d1 execute portfolio-edge-monitor --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target TEXT NOT NULL,
  status INTEGER NOT NULL,
  latency_ms INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  checked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_checks_target_time
  ON checks (target, checked_at DESC);
