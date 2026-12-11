import { getDb } from "../client";
import { newId } from "../id";
import { nowIso } from "../../lib/dates";
import type {
  Habit,
  HabitToday,
  ID,
  IsoDateTime,
  LocalDate,
  RoutineTime,
} from "../../types/domain";

export interface HabitInput {
  name: string;
  targetPerWeek?: number;
  routineTime?: RoutineTime;
  targetMetric?: number | null;
  unit?: string | null;
}

export interface HabitPatch {
  name?: string;
  targetPerWeek?: number;
  routineTime?: RoutineTime;
  targetMetric?: number | null;
  unit?: string | null;
}

export interface HabitLog {
  habitId: ID;
  logDate: LocalDate;
  completed: boolean;
  metricValue: number | null;
}

interface HabitRow {
  id: ID;
  name: string;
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
  metric_today: number | null;
}

interface HabitLogRow {
  habit_id: ID;
  log_date: LocalDate;
  completed: number;
  metric_value: number | null;
}

export function rowToHabit(row: HabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    targetPerWeek: row.target_per_week,
    routineTime: row.routine_time,
    targetMetric: row.target_metric,
    unit: row.unit,
    sortOrder: row.sort_order,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

const HABIT_COLUMNS =
  "id, name, target_per_week, routine_time, target_metric, unit, sort_order, is_active, created_at";

async function getHabitById(id: ID): Promise<Habit> {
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
    `SELECT h.id, h.name, h.target_per_week, h.routine_time, h.target_metric, h.unit,
            h.sort_order, h.is_active, h.created_at,
            l.completed AS completed_today, l.metric_value AS metric_today
     FROM habits h
     LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.log_date = $1 AND l.deleted_at IS NULL
     WHERE h.deleted_at IS NULL AND h.is_active = 1
     ORDER BY h.sort_order, h.created_at`,
    [today],
  );
  return rows.map((row) => ({
    ...rowToHabit(row),
    completedToday: row.completed_today === 1,
    metricToday: row.metric_today,
  }));
}

export async function listLogsInRange(from: LocalDate, to: LocalDate): Promise<HabitLog[]> {
  const db = await getDb();
  const rows = await db.select<HabitLogRow[]>(
    `SELECT habit_id, log_date, completed, metric_value FROM habit_logs
     WHERE deleted_at IS NULL AND log_date BETWEEN $1 AND $2
     ORDER BY log_date, habit_id`,
    [from, to],
  );
  return rows.map((row) => ({
    habitId: row.habit_id,
    logDate: row.log_date,
    completed: row.completed === 1,
    metricValue: row.metric_value,
  }));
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

export async function toggleHabit(
  habitId: ID,
  date: LocalDate,
  completed: boolean,
): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    `INSERT INTO habit_logs (id, habit_id, log_date, completed, metric_value, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, NULL, $5, $5, NULL)
     ON CONFLICT(habit_id, log_date) DO UPDATE SET
       completed = excluded.completed,
       updated_at = excluded.updated_at,
       deleted_at = NULL`,
    [newId(), habitId, date, completed ? 1 : 0, now],
  );
}

export async function setHabitMetric(
  habitId: ID,
  date: LocalDate,
  value: number | null,
): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  const completed = value !== null && value > 0 ? 1 : 0;
  await db.execute(
    `INSERT INTO habit_logs (id, habit_id, log_date, completed, metric_value, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6, NULL)
     ON CONFLICT(habit_id, log_date) DO UPDATE SET
       metric_value = excluded.metric_value,
       completed = CASE WHEN excluded.metric_value IS NOT NULL AND excluded.metric_value > 0 THEN 1 ELSE habit_logs.completed END,
       updated_at = excluded.updated_at,
       deleted_at = NULL`,
    [newId(), habitId, date, completed, value, now],
  );
}

export async function listAllHabits(): Promise<Habit[]> {
  const db = await getDb();
  const rows = await db.select<HabitRow[]>(
    `SELECT ${HABIT_COLUMNS} FROM habits WHERE deleted_at IS NULL ORDER BY sort_order, created_at`,
  );
  return rows.map(rowToHabit);
}

export async function createHabit(i: HabitInput): Promise<Habit> {
  const name = i.name.trim();
  if (!name) throw new Error("Nama habit wajib diisi");
  const unit = i.unit?.trim() ? i.unit.trim() : null;
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO habits (id, name, target_per_week, routine_time, target_metric, unit, sort_order, is_active, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM habits), 1, $7, $7, NULL)`,
    [
      id,
      name,
      i.targetPerWeek ?? 5,
      i.routineTime ?? "Pagi",
      i.targetMetric ?? null,
      unit,
      now,
    ],
  );
  return getHabitById(id);
}

const HABIT_PATCH_COLUMNS = {
  name: "name",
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
    const value =
      key === "name" && typeof raw === "string"
        ? raw.trim()
        : key === "unit" && typeof raw === "string"
          ? raw.trim() || null
          : raw;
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
