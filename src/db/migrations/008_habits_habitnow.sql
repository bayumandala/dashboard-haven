-- 008_habits_habitnow.sql — Pola HabitNow (evaluasi, frekuensi, status, catatan, checklist)

ALTER TABLE habits ADD COLUMN description TEXT;
ALTER TABLE habits ADD COLUMN category TEXT NOT NULL DEFAULT 'Umum';
ALTER TABLE habits ADD COLUMN color TEXT NOT NULL DEFAULT 'sage';
ALTER TABLE habits ADD COLUMN icon TEXT NOT NULL DEFAULT 'sparkles';
ALTER TABLE habits ADD COLUMN evaluation_type TEXT NOT NULL DEFAULT 'boolean'
  CHECK (evaluation_type IN ('boolean','numeric','timer','checklist'));
ALTER TABLE habits ADD COLUMN goal_operator TEXT NOT NULL DEFAULT 'at_least'
  CHECK (goal_operator IN ('at_least','less_than','exact'));
ALTER TABLE habits ADD COLUMN frequency_type TEXT NOT NULL DEFAULT 'days_per_week'
  CHECK (frequency_type IN ('daily','weekdays','days_per_week','interval'));
ALTER TABLE habits ADD COLUMN frequency_config TEXT;
ALTER TABLE habits ADD COLUMN start_date TEXT;
ALTER TABLE habits ADD COLUMN end_date TEXT;
ALTER TABLE habits ADD COLUMN priority INTEGER NOT NULL DEFAULT 1;
ALTER TABLE habits ADD COLUMN checklist_required INTEGER;

UPDATE habits
SET evaluation_type = 'numeric'
WHERE target_metric IS NOT NULL AND evaluation_type = 'boolean';

UPDATE habits
SET frequency_type = 'daily'
WHERE target_per_week = 7 AND frequency_type = 'days_per_week';

ALTER TABLE habit_logs ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending','done','skipped','failed'));
ALTER TABLE habit_logs ADD COLUMN note TEXT;
ALTER TABLE habit_logs ADD COLUMN target_snapshot REAL;

UPDATE habit_logs
SET status = 'done'
WHERE completed = 1 AND status = 'pending';

CREATE TABLE IF NOT EXISTS habit_subtasks (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS habit_subtask_logs (
  id TEXT PRIMARY KEY,
  subtask_id TEXT NOT NULL REFERENCES habit_subtasks(id) ON DELETE CASCADE,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (subtask_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_habit_subtasks_habit
  ON habit_subtasks(habit_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_habit_subtask_logs_habit_date
  ON habit_subtask_logs(habit_id, log_date);
