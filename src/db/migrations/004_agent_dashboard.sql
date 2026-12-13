CREATE TABLE IF NOT EXISTS agy_quota_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_group TEXT NOT NULL,
  window_label TEXT NOT NULL,
  remaining_pct INTEGER NOT NULL CHECK (remaining_pct BETWEEN 0 AND 100),
  reset_at TEXT,
  recorded_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agy_quota_lookup
  ON agy_quota_snapshots(model_group, window_label, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_agy_quota_recorded
  ON agy_quota_snapshots(recorded_at);

CREATE TABLE IF NOT EXISTS agent_projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  path TEXT NOT NULL UNIQUE COLLATE NOCASE,
  linked_project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_projects_sort
  ON agent_projects(sort_order, created_at);
