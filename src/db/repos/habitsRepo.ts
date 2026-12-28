import { getDb } from "../client";
import { newId } from "../id";
import { nowIso } from "../../lib/dates";
import { evaluateGoalMet } from "../../lib/habitMath";
import type {
  Habit,
  HabitColor,
  HabitEvaluationType,
  HabitFrequencyType,
  HabitGoalOperator,
  HabitLogStatus,
  HabitSubtask,
  HabitSubtaskLog,
  HabitToday,
  ID,
  IsoDateTime,
  LocalDate,
  RoutineTime,
} from "../../types/domain";

export interface HabitInput {
  name: string;
  description?: string | null;
  category?: string;
  color?: HabitColor;
  icon?: string;
  evaluationType?: HabitEvaluationType;
  goalOperator?: HabitGoalOperator;
  frequencyType?: HabitFrequencyType;
  frequencyConfig?: string | null;
  startDate?: LocalDate | null;
  endDate?: LocalDate | null;
  priority?: number;
  checklistRequired?: number | null;
  targetPerWeek?: number;
  routineTime?: RoutineTime;
  targetMetric?: number | null;
  unit?: string | null;
  subtasks?: string[];
}

export interface HabitPatch {
  name?: string;
  description?: string | null;
  category?: string;
  color?: HabitColor;
  icon?: string;
  evaluationType?: HabitEvaluationType;
  goalOperator?: HabitGoalOperator;
  frequencyType?: HabitFrequencyType;
  frequencyConfig?: string | null;
  startDate?: LocalDate | null;
  endDate?: LocalDate | null;
  priority?: number;
  checklistRequired?: number | null;
  targetPerWeek?: number;
  routineTime?: RoutineTime;
  targetMetric?: number | null;
  unit?: string | null;
}

export interface HabitLog {
  habitId: ID;
  logDate: LocalDate;
  completed: boolean;
  status: HabitLogStatus;
  metricValue: number | null;
  note: string | null;
  targetSnapshot: number | null;
}

interface HabitRow {
  id: ID;
  name: string;
  description: string | null;
  category: string;
  color: HabitColor;
  icon: string;
  evaluation_type: HabitEvaluationType;
  goal_operator: HabitGoalOperator;
  frequency_type: HabitFrequencyType;
  frequency_config: string | null;
  start_date: LocalDate | null;
  end_date: LocalDate | null;
  priority: number;
  checklist_required: number | null;
  target_per_week: number;
  routine_time: RoutineTime;
  target_metric: number | null;
  unit: string | null;
  sort_order: number;
  is_active: number;
  created_at: IsoDateTime;
}

interface HabitTodayRow extends HabitRow {
  completed_today: number | null;
  status_today: HabitLogStatus | null;
  metric_today: number | null;
  note_today: string | null;
}

interface HabitLogRow {
  habit_id: ID;
  log_date: LocalDate;
  completed: number;
  status: HabitLogStatus | null;
  metric_value: number | null;
  note: string | null;
  target_snapshot: number | null;
}

interface HabitSubtaskRow {
  id: ID;
  habit_id: ID;
  title: string;
  sort_order: number;
  is_active: number;
}

interface HabitSubtaskLogRow {
  subtask_id: ID;
  habit_id: ID;
  log_date: LocalDate;
  completed: number;
}

export function rowToHabit(row: HabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    category: row.category || "Umum",
    color: row.color || "sage",
    icon: row.icon || "sparkles",
    evaluationType: row.evaluation_type || "boolean",
    goalOperator: row.goal_operator || "at_least",
    frequencyType: row.frequency_type || "days_per_week",
    frequencyConfig: row.frequency_config ?? null,
    startDate: row.start_date ?? null,
    endDate: row.end_date ?? null,
    priority: row.priority ?? 1,
    checklistRequired: row.checklist_required ?? null,
    targetPerWeek: row.target_per_week,
    routineTime: row.routine_time,
    targetMetric: row.target_metric,
    unit: row.unit,
    sortOrder: row.sort_order,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

function rowToLog(row: HabitLogRow): HabitLog {
  const completed = row.completed === 1;
  const status: HabitLogStatus = row.status ?? (completed ? "done" : "pending");
  return {
    habitId: row.habit_id,
    logDate: row.log_date,
    completed,
    status,
    metricValue: row.metric_value,
    note: row.note ?? null,
    targetSnapshot: row.target_snapshot ?? null,
  };
}

const HABIT_COLUMNS =
  "id, name, description, category, color, icon, evaluation_type, goal_operator, frequency_type, frequency_config, start_date, end_date, priority, checklist_required, target_per_week, routine_time, target_metric, unit, sort_order, is_active, created_at";

const HABIT_COLUMNS_PREFIXED =
  "h.id, h.name, h.description, h.category, h.color, h.icon, h.evaluation_type, h.goal_operator, h.frequency_type, h.frequency_config, h.start_date, h.end_date, h.priority, h.checklist_required, h.target_per_week, h.routine_time, h.target_metric, h.unit, h.sort_order, h.is_active, h.created_at";

export async function getHabitById(id: ID): Promise<Habit> {
  const db = await getDb();
  const rows = await db.select<HabitRow[]>(
    `SELECT ${HABIT_COLUMNS} FROM habits WHERE id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) throw new Error("Habit tidak ditemukan");
  return rowToHabit(row);
}

export async function listHabitsToday(today: LocalDate): Promise<HabitToday[]> {
  const db = await getDb();
  const rows = await db.select<HabitTodayRow[]>(
    `SELECT ${HABIT_COLUMNS_PREFIXED},
            l.completed AS completed_today, l.status AS status_today,
            l.metric_value AS metric_today, l.note AS note_today
     FROM habits h
     LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.log_date = $1 AND l.deleted_at IS NULL
     WHERE h.deleted_at IS NULL AND h.is_active = 1
     ORDER BY h.priority DESC, h.sort_order, h.created_at`,
    [today],
  );
  return rows.map((row) => {
    const completedToday = row.completed_today === 1;
    const statusToday: HabitLogStatus =
      row.status_today ?? (completedToday ? "done" : "pending");
    return {
      ...rowToHabit(row),
      completedToday,
      statusToday,
      metricToday: row.metric_today,
      noteToday: row.note_today ?? null,
    };
  });
}

export async function listLogsInRange(from: LocalDate, to: LocalDate): Promise<HabitLog[]> {
  const db = await getDb();
  const rows = await db.select<HabitLogRow[]>(
    `SELECT habit_id, log_date, completed, status, metric_value, note, target_snapshot
     FROM habit_logs
     WHERE deleted_at IS NULL AND log_date BETWEEN $1 AND $2
     ORDER BY log_date, habit_id`,
    [from, to],
  );
  return rows.map(rowToLog);
}

export async function listLogsForHabit(
  habitId: ID,
  from?: LocalDate,
  to?: LocalDate,
): Promise<HabitLog[]> {
  const db = await getDb();
  if (from && to) {
    const rows = await db.select<HabitLogRow[]>(
      `SELECT habit_id, log_date, completed, status, metric_value, note, target_snapshot
       FROM habit_logs
       WHERE deleted_at IS NULL AND habit_id = $1 AND log_date BETWEEN $2 AND $3
       ORDER BY log_date DESC`,
      [habitId, from, to],
    );
    return rows.map(rowToLog);
  }
  const rows = await db.select<HabitLogRow[]>(
    `SELECT habit_id, log_date, completed, status, metric_value, note, target_snapshot
     FROM habit_logs
     WHERE deleted_at IS NULL AND habit_id = $1
     ORDER BY log_date DESC`,
    [habitId],
  );
  return rows.map(rowToLog);
}

export async function listCompletedHabitLogs(
  upTo: LocalDate,
): Promise<Pick<HabitLog, "habitId" | "logDate" | "completed">[]> {
  const db = await getDb();
  const rows = await db.select<Pick<HabitLogRow, "habit_id" | "log_date">[]>(
    `SELECT habit_id, log_date FROM habit_logs
     WHERE deleted_at IS NULL AND completed = 1 AND log_date <= $1
     ORDER BY log_date DESC`,
    [upTo],
  );
  return rows.map((row) => ({
    habitId: row.habit_id,
    logDate: row.log_date,
    completed: true,
  }));
}

export async function setHabitStatus(
  habitId: ID,
  date: LocalDate,
  status: HabitLogStatus,
): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  const completed = status === "done" ? 1 : 0;
  await db.execute(
    `INSERT INTO habit_logs (id, habit_id, log_date, completed, status, metric_value, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, $5, NULL, $6, $6, NULL)
     ON CONFLICT(habit_id, log_date) DO UPDATE SET
       completed = excluded.completed,
       status = excluded.status,
       updated_at = excluded.updated_at,
       deleted_at = NULL`,
    [newId(), habitId, date, completed, status, now],
  );
}

export async function toggleHabit(
  habitId: ID,
  date: LocalDate,
  completed: boolean,
): Promise<void> {
  await setHabitStatus(habitId, date, completed ? "done" : "pending");
}

export async function setHabitMetric(
  habitId: ID,
  date: LocalDate,
  value: number | null,
): Promise<void> {
  const db = await getDb();
  const habit = await getHabitById(habitId);
  const now = nowIso();
  const met = evaluateGoalMet(value, habit.targetMetric, habit.goalOperator);
  const completed = met ? 1 : 0;
  const status: HabitLogStatus = met ? "done" : "pending";
  await db.execute(
    `INSERT INTO habit_logs (id, habit_id, log_date, completed, status, metric_value, target_snapshot, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, NULL)
     ON CONFLICT(habit_id, log_date) DO UPDATE SET
       metric_value = excluded.metric_value,
       target_snapshot = excluded.target_snapshot,
       completed = excluded.completed,
       status = CASE WHEN habit_logs.status = 'skipped' AND excluded.completed = 0 THEN 'skipped' ELSE excluded.status END,
       updated_at = excluded.updated_at,
       deleted_at = NULL`,
    [newId(), habitId, date, completed, status, value, habit.targetMetric, now],
  );
}

export async function setHabitNote(
  habitId: ID,
  date: LocalDate,
  note: string | null,
): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  const cleaned = note?.trim() ? note.trim() : null;
  await db.execute(
    `INSERT INTO habit_logs (id, habit_id, log_date, completed, status, metric_value, note, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, 0, 'pending', NULL, $4, $5, $5, NULL)
     ON CONFLICT(habit_id, log_date) DO UPDATE SET
       note = excluded.note,
       updated_at = excluded.updated_at,
       deleted_at = NULL`,
    [newId(), habitId, date, cleaned, now],
  );
}

export async function listAllHabits(): Promise<Habit[]> {
  const db = await getDb();
  const rows = await db.select<HabitRow[]>(
    `SELECT ${HABIT_COLUMNS} FROM habits WHERE deleted_at IS NULL ORDER BY priority DESC, sort_order, created_at`,
  );
  return rows.map(rowToHabit);
}

export async function createHabit(i: HabitInput): Promise<Habit> {
  const name = i.name.trim();
  if (!name) throw new Error("Nama habit wajib diisi");
  const unit = i.unit?.trim() ? i.unit.trim() : null;
  const description = i.description?.trim() ? i.description.trim() : null;
  const evaluationType: HabitEvaluationType =
    i.evaluationType ?? (i.targetMetric != null ? "numeric" : "boolean");
  const frequencyType: HabitFrequencyType =
    i.frequencyType ?? ((i.targetPerWeek ?? 5) === 7 ? "daily" : "days_per_week");

  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO habits (
       id, name, description, category, color, icon,
       evaluation_type, goal_operator, frequency_type, frequency_config,
       start_date, end_date, priority, checklist_required,
       target_per_week, routine_time, target_metric, unit,
       sort_order, is_active, created_at, updated_at, deleted_at
     )
     VALUES (
       $1, $2, $3, $4, $5, $6,
       $7, $8, $9, $10,
       $11, $12, $13, $14,
       $15, $16, $17, $18,
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM habits), 1, $19, $19, NULL
     )`,
    [
      id,
      name,
      description,
      i.category?.trim() || "Umum",
      i.color ?? "sage",
      i.icon ?? "sparkles",
      evaluationType,
      i.goalOperator ?? "at_least",
      frequencyType,
      i.frequencyConfig ?? null,
      i.startDate ?? null,
      i.endDate ?? null,
      i.priority ?? 1,
      i.checklistRequired ?? null,
      i.targetPerWeek ?? 5,
      i.routineTime ?? "Pagi",
      i.targetMetric ?? null,
      unit,
      now,
    ],
  );

  if (i.subtasks && i.subtasks.length > 0) {
    let order = 0;
    for (const rawTitle of i.subtasks) {
      const title = rawTitle.trim();
      if (!title) continue;
      order += 1;
      await db.execute(
        `INSERT INTO habit_subtasks (id, habit_id, title, sort_order, is_active, created_at, updated_at, deleted_at)
         VALUES ($1, $2, $3, $4, 1, $5, $5, NULL)`,
        [newId(), id, title, order, now],
      );
    }
  }

  return getHabitById(id);
}

const HABIT_PATCH_COLUMNS = {
  name: "name",
  description: "description",
  category: "category",
  color: "color",
  icon: "icon",
  evaluationType: "evaluation_type",
  goalOperator: "goal_operator",
  frequencyType: "frequency_type",
  frequencyConfig: "frequency_config",
  startDate: "start_date",
  endDate: "end_date",
  priority: "priority",
  checklistRequired: "checklist_required",
  targetPerWeek: "target_per_week",
  routineTime: "routine_time",
  targetMetric: "target_metric",
  unit: "unit",
} as const;

export async function updateHabit(id: ID, patch: HabitPatch): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, column] of Object.entries(HABIT_PATCH_COLUMNS)) {
    const raw = patch[key as keyof typeof HABIT_PATCH_COLUMNS];
    if (raw === undefined) continue;
    let value: unknown = raw;
    if (key === "name" && typeof raw === "string") value = raw.trim();
    else if ((key === "unit" || key === "description") && typeof raw === "string") {
      value = raw.trim() || null;
    } else if (key === "category" && typeof raw === "string") {
      value = raw.trim() || "Umum";
    }
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }
  if (sets.length === 0) return;
  params.push(nowIso());
  sets.push(`updated_at = $${params.length}`);
  params.push(id);
  const db = await getDb();
  await db.execute(
    `UPDATE habits SET ${sets.join(", ")} WHERE id = $${params.length} AND deleted_at IS NULL`,
    params,
  );
}

export async function archiveHabit(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE habits SET is_active = 0, updated_at = $2 WHERE id = $1 AND deleted_at IS NULL",
    [id, nowIso()],
  );
}

export async function restoreHabit(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE habits SET is_active = 1, updated_at = $2 WHERE id = $1 AND deleted_at IS NULL",
    [id, nowIso()],
  );
}

export async function resetHabitProgress(id: ID): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE habit_logs SET deleted_at = $2, updated_at = $2 WHERE habit_id = $1 AND deleted_at IS NULL",
    [id, now],
  );
  await db.execute("DELETE FROM habit_subtask_logs WHERE habit_id = $1", [id]);
}

export async function deleteHabit(id: ID): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE habits SET deleted_at = $2, is_active = 0, updated_at = $2 WHERE id = $1",
    [id, now],
  );
}

// --- Checklist / Subtasks ---

export async function listHabitSubtasks(habitId?: ID): Promise<HabitSubtask[]> {
  const db = await getDb();
  const rows = habitId
    ? await db.select<HabitSubtaskRow[]>(
        `SELECT id, habit_id, title, sort_order, is_active
         FROM habit_subtasks
         WHERE deleted_at IS NULL AND is_active = 1 AND habit_id = $1
         ORDER BY sort_order, created_at`,
        [habitId],
      )
    : await db.select<HabitSubtaskRow[]>(
        `SELECT id, habit_id, title, sort_order, is_active
         FROM habit_subtasks
         WHERE deleted_at IS NULL AND is_active = 1
         ORDER BY habit_id, sort_order, created_at`,
      );
  return rows.map((r) => ({
    id: r.id,
    habitId: r.habit_id,
    title: r.title,
    sortOrder: r.sort_order,
    isActive: r.is_active === 1,
  }));
}

export async function listSubtaskLogsForDate(logDate: LocalDate): Promise<HabitSubtaskLog[]> {
  const db = await getDb();
  const rows = await db.select<HabitSubtaskLogRow[]>(
    `SELECT subtask_id, habit_id, log_date, completed
     FROM habit_subtask_logs
     WHERE log_date = $1`,
    [logDate],
  );
  return rows.map((r) => ({
    subtaskId: r.subtask_id,
    habitId: r.habit_id,
    logDate: r.log_date,
    completed: r.completed === 1,
  }));
}

export async function addHabitSubtask(habitId: ID, title: string): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) return;
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    `INSERT INTO habit_subtasks (id, habit_id, title, sort_order, is_active, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM habit_subtasks WHERE habit_id = $2), 1, $4, $4, NULL)`,
    [newId(), habitId, trimmed, now],
  );
}

export async function deleteHabitSubtask(subtaskId: ID): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE habit_subtasks SET deleted_at = $2, is_active = 0, updated_at = $2 WHERE id = $1",
    [subtaskId, now],
  );
}

export async function toggleHabitSubtask(
  habitId: ID,
  subtaskId: ID,
  logDate: LocalDate,
  completed: boolean,
): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    `INSERT INTO habit_subtask_logs (id, subtask_id, habit_id, log_date, completed, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6)
     ON CONFLICT(subtask_id, log_date) DO UPDATE SET
       completed = excluded.completed,
       updated_at = excluded.updated_at`,
    [newId(), subtaskId, habitId, logDate, completed ? 1 : 0, now],
  );

  // Sync parent habit_logs completion based on checklistRequired (default: all active subtasks)
  const [habit, subtasks, logs] = await Promise.all([
    getHabitById(habitId),
    listHabitSubtasks(habitId),
    listSubtaskLogsForDate(logDate),
  ]);
  const activeIds = new Set(subtasks.map((s) => s.id));
  const doneCount = logs.filter((l) => l.habitId === habitId && l.completed && activeIds.has(l.subtaskId)).length;
  const required =
    habit.checklistRequired && habit.checklistRequired > 0
      ? Math.min(habit.checklistRequired, subtasks.length)
      : subtasks.length;
  const isDone = subtasks.length > 0 && doneCount >= required;
  await setHabitStatus(habitId, logDate, isDone ? "done" : "pending");
}
