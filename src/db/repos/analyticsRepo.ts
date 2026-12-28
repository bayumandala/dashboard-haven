import { getDb } from "../client";
import { addDays, localDayBoundsUtc } from "../../lib/dates";
import type {
  DailyReview,
  Habit,
  ID,
  IsoDateTime,
  LocalDate,
} from "../../types/domain";
import {
  listAllHabits,
  listLogsInRange,
  type HabitLog,
} from "./habitsRepo";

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
    listAllHabits().then((all) => all.filter((h) => h.isActive)),
    listLogsInRange(from, today),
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
    habits: habitRows,
    habitLogs: logRows,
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
