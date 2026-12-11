-- 001_init.sql — Haven initial schema (dibungkus BEGIN/COMMIT oleh migrate.ts)

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  category TEXT NOT NULL CHECK (category IN ('Kerja','Pribadi')),
  lifecycle_status TEXT NOT NULL DEFAULT 'Aktif' CHECK (lifecycle_status IN ('Ide','Aktif','Ditunda','Selesai')),
  health_status TEXT NOT NULL DEFAULT 'Aman' CHECK (health_status IN ('Aman','Berisiko','Terhambat')),
  blocker_note TEXT,
  deadline TEXT,                         -- YYYY-MM-DD lokal
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS email_digests (           -- cache M2 (kosong di M1)
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL UNIQUE,                     -- Outlook EntryID
  conversation_id TEXT,
  thread_count INTEGER NOT NULL DEFAULT 1,
  sender_name TEXT NOT NULL,
  sender_email TEXT,
  subject TEXT NOT NULL,
  received_at TEXT NOT NULL,                         -- ISO UTC
  category TEXT NOT NULL CHECK (category IN ('Action','FYI','Schedule')),
  extractive_summary TEXT NOT NULL,
  ai_summary TEXT,
  triage_status TEXT NOT NULL DEFAULT 'pending' CHECK (triage_status IN ('pending','task_created','archived')),
  linked_project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  source_email_id TEXT REFERENCES email_digests(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 500),
  priority TEXT NOT NULL DEFAULT 'Inbox' CHECK (priority IN ('MIT','Reguler','Inbox')),
  importance TEXT NOT NULL DEFAULT 'Med' CHECK (importance IN ('High','Med','Low')),
  due_date TEXT,                                     -- YYYY-MM-DD lokal
  est_minutes INTEGER NOT NULL DEFAULT 30 CHECK (est_minutes BETWEEN 0 AND 1440),
  actual_minutes INTEGER NOT NULL DEFAULT 0 CHECK (actual_minutes >= 0),
  is_done INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0,1)),
  completed_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,                               -- = sessionId dari timerStore (idempoten)
  task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  planned_minutes INTEGER NOT NULL CHECK (planned_minutes > 0),
  actual_minutes INTEGER NOT NULL CHECK (actual_minutes >= 0),
  started_at TEXT NOT NULL, ended_at TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 1 CHECK (completed IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  target_per_week INTEGER NOT NULL DEFAULT 5 CHECK (target_per_week BETWEEN 1 AND 7),
  routine_time TEXT NOT NULL DEFAULT 'Pagi' CHECK (routine_time IN ('Pagi','Siang','Malam')),
  target_metric REAL,
  unit TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS habit_logs (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)),
  metric_value REAL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
  UNIQUE (habit_id, log_date)
);

CREATE TABLE IF NOT EXISTS skill_logs (               -- dipakai M3 (Tab Habits)
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  source_material TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 0,
  key_takeaway TEXT,
  log_date TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS daily_reviews (
  id TEXT PRIMARY KEY,
  review_date TEXT NOT NULL UNIQUE,
  energy_score INTEGER CHECK (energy_score BETWEEN 1 AND 5),
  focus_score INTEGER CHECK (focus_score BETWEEN 1 AND 5),
  daily_win TEXT,
  adjustment_note TEXT,
  closed_at TEXT,                                    -- TAMBAHAN: waktu "Selesaikan Hari"
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS calendar_events_cache (
  id TEXT PRIMARY KEY,
  external_uid TEXT,                                 -- UID .ics (NULL untuk local)
  source TEXT NOT NULL CHECK (source IN ('outlook','google','local')),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 300),
  location TEXT,
  meeting_url TEXT,
  start_time TEXT NOT NULL,                          -- ISO UTC (toISOString)
  end_time TEXT NOT NULL,
  is_all_day INTEGER NOT NULL DEFAULT 0 CHECK (is_all_day IN (0,1)),
  response_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (response_status IN ('confirmed','tentative','declined')),
  last_synced TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
  CHECK (end_time >= start_time)
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Indeks
CREATE INDEX IF NOT EXISTS idx_tasks_due_done     ON tasks(due_date, is_done)            WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_priority_due ON tasks(priority, due_date)           WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_project      ON tasks(project_id, is_done)          WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_completed    ON tasks(completed_at)                 WHERE deleted_at IS NULL AND is_done = 1;
CREATE INDEX IF NOT EXISTS idx_projects_life      ON projects(lifecycle_status, category) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_focus_started      ON focus_sessions(started_at)          WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_habit_logs_date    ON habit_logs(log_date)                WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_skill_logs_date    ON skill_logs(log_date)                WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_calendar_start     ON calendar_events_cache(start_time)   WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_calendar_external
  ON calendar_events_cache(source, external_uid, start_time) WHERE external_uid IS NOT NULL;  -- ekspansi RRULE M2
CREATE INDEX IF NOT EXISTS idx_email_received     ON email_digests(received_at DESC)     WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_email_triage       ON email_digests(category, triage_status) WHERE deleted_at IS NULL;
