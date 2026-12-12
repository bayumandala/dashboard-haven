import { getDb } from "../client";
import { addDays, localDayBoundsUtc } from "../../lib/dates";
import type {
  DailyReview,
  Habit,
  ID,
  IsoDateTime,
  LocalDate,
  RoutineTime,
} from "../../types/domain";
import type { HabitLog } from "./habitsRepo";

export interface AnalyticsTask {
  priority: string;
  dueDate: LocalDate | null;
  isDone: boolean;
  completedAt: IsoDateTime | null;
}

export interface AnalyticsFocusSession {
  startedAt: IsoDateTime;
  actualMinutes: number;
  plannedMinutes: number;
  completed: boolean;
}

export interface AnalyticsData {
  dates: LocalDate[];
  tasks: AnalyticsTask[];
  focusSessions: AnalyticsFocusSession[];
  habits: Habit[];
  habitLogs: HabitLog[];
  reviews: DailyReview[];
}

interface TaskRow {
  priority: string;
  due_date: LocalDate | null;
  is_done: number;
  completed_at: IsoDateTime | null;
}

interface FocusRow {
  started_at: IsoDateTime;
  actual_minutes: number;
  planned_minutes: number;
  completed: number;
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

interface HabitLogRow {
  habit_id: ID;
  log_date: LocalDate;
  completed: number;
  metric_value: number | null;
}

interface ReviewRow {
  id: ID;
  review_date: LocalDate;
  energy_score: number | null;
  focus_score: number | null;
  daily_win: string | null;
  adjustment_note: string | null;
  closed_at: IsoDateTime | null;
}

export async function listAnalyticsData(today: LocalDate): Promise<AnalyticsData> {
  const from = addDays(today, -29);
  const dates: LocalDate[] = Array.from({ length: 30 }, (_, i) => addDays(from, i));
  const { startUtc } = localDayBoundsUtc(from);
  const { endUtc } = localDayBoundsUtc(today);
  const db = await getDb();

  const [taskRows, focusRows, habitRows, logRows, reviewRows] = await Promise.all([
    db.select<TaskRow[]>(
      `SELECT priority, due_date, is_done, completed_at FROM tasks
       WHERE deleted_at IS NULL AND priority = 'MIT'
         AND ((due_date BETWEEN $1 AND $2)
           OR (due_date IS NULL AND is_done = 1 AND completed_at >= $3 AND completed_at < $4))
       ORDER BY due_date, completed_at`,
      [from, today, startUtc, endUtc],
    ),
    db.select<FocusRow[]>(
      `SELECT started_at, actual_minutes, planned_minutes, completed FROM focus_sessions
       WHERE deleted_at IS NULL AND started_at >= $1 AND started_at < $2
       ORDER BY started_at`,
      [startUtc, endUtc],
    ),
    db.select<HabitRow[]>(
      `SELECT id, name, target_per_week, routine_time, target_metric, unit, sort_order, is_active, created_at
       FROM habits WHERE deleted_at IS NULL AND is_active = 1
       ORDER BY sort_order, created_at`,
    ),
    db.select<HabitLogRow[]>(
      `SELECT habit_id, log_date, completed, metric_value FROM habit_logs
       WHERE deleted_at IS NULL AND log_date BETWEEN $1 AND $2
       ORDER BY log_date, habit_id`,
      [from, today],
    ),
    db.select<ReviewRow[]>(
      `SELECT id, review_date, energy_score, focus_score, daily_win, adjustment_note, closed_at
       FROM daily_reviews
       WHERE deleted_at IS NULL AND review_date BETWEEN $1 AND $2
       ORDER BY review_date`,
      [from, today],
    ),
  ]);

  return {
    dates,
    tasks: taskRows.map((row) => ({
      priority: row.priority,
      dueDate: row.due_date,
      isDone: row.is_done === 1,
      completedAt: row.completed_at,
    })),
    focusSessions: focusRows.map((row) => ({
      startedAt: row.started_at,
      actualMinutes: row.actual_minutes,
      plannedMinutes: row.planned_minutes,
      completed: row.completed === 1,
    })),
    habits: habitRows.map((row) => ({
      id: row.id,
      name: row.name,
      targetPerWeek: row.target_per_week,
      routineTime: row.routine_time,
      targetMetric: row.target_metric,
      unit: row.unit,
      sortOrder: row.sort_order,
      isActive: row.is_active === 1,
      createdAt: row.created_at,
    })),
    habitLogs: logRows.map((row) => ({
      habitId: row.habit_id,
      logDate: row.log_date,
      completed: row.completed === 1,
      metricValue: row.metric_value,
    })),
    reviews: reviewRows.map((row) => ({
      id: row.id,
      reviewDate: row.review_date,
      energyScore: row.energy_score,
      focusScore: row.focus_score,
      dailyWin: row.daily_win,
      adjustmentNote: row.adjustment_note,
      closedAt: row.closed_at,
    })),
  };
}
