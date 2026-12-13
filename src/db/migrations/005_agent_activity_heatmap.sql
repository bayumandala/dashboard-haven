CREATE TABLE IF NOT EXISTS agent_activity_daily (
  date TEXT PRIMARY KEY,
  opencode_messages INTEGER NOT NULL DEFAULT 0 CHECK (opencode_messages >= 0),
  opencode_tokens INTEGER NOT NULL DEFAULT 0 CHECK (opencode_tokens >= 0),
  opencode_cost REAL NOT NULL DEFAULT 0 CHECK (opencode_cost >= 0),
  haven_tasks INTEGER NOT NULL DEFAULT 0 CHECK (haven_tasks >= 0),
  agy_steps INTEGER NOT NULL DEFAULT 0 CHECK (agy_steps >= 0),
  agy_fallback_used INTEGER NOT NULL DEFAULT 0 CHECK (agy_fallback_used IN (0, 1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agy_transcript_scan_state (
  conversation_id TEXT PRIMARY KEY,
  mtime_ms INTEGER NOT NULL,
  file_size INTEGER NOT NULL,
  daily_counts_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_activity_daily_updated
  ON agent_activity_daily(updated_at);
