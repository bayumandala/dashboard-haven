import { toLocalDate } from "./dates";
import type { IsoDateTime, LocalDate } from "../types/domain";

export interface MitTaskLike {
  priority: string;
  dueDate: LocalDate | null;
  isDone: boolean;
  completedAt?: IsoDateTime | null;
}

export interface DailyMitPoint {
  date: LocalDate;
  total: number;
  done: number;
  pct: number | null;
}

export interface HabitLike {
  id: string;
  isActive?: boolean;
}

export interface HabitLogLike {
  habitId: string;
  logDate: LocalDate;
  completed: boolean;
}

export interface HabitConsistencyPoint {
  date: LocalDate;
  completed: number;
  total: number;
  pct: number | null;
}

export interface ReviewLike {
  reviewDate: LocalDate;
  energyScore: number | null;
  focusScore: number | null;
}

export interface ScoreLevelCorrelation {
  score: number;
  days: number;
  totalMit: number;
  doneMit: number;
  avgMitPct: number | null;
}

export interface WeeklySummary {
  from: LocalDate | null;
  to: LocalDate | null;
  days: number;
  totalMit: number;
  doneMit: number;
  mitPct: number | null;
  reviewDays: number;
  avgEnergy: number | null;
  avgFocus: number | null;
}

export interface EnergyFocusCorrelation {
  byEnergy: ScoreLevelCorrelation[];
  byFocus: ScoreLevelCorrelation[];
  weekly: WeeklySummary;
}

function pctOf(done: number, total: number): number | null {
  return total === 0 ? null : Math.round((done / total) * 100);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function avgOf(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function buildDailyMitSeries(
  dates: LocalDate[],
  tasks: MitTaskLike[],
): DailyMitPoint[] {
  const byDate = new Map<LocalDate, { total: number; done: number }>();
  for (const date of dates) byDate.set(date, { total: 0, done: 0 });

  for (const task of tasks) {
    if (task.priority !== "MIT") continue;
    const date =
      task.dueDate ??
      (task.completedAt ? toLocalDate(new Date(task.completedAt)) : null);
    if (!date) continue;
    const bucket = byDate.get(date);
    if (!bucket) continue;
    bucket.total += 1;
    if (task.isDone) bucket.done += 1;
  }

  return dates.map((date) => {
    const bucket = byDate.get(date) ?? { total: 0, done: 0 };
    return { date, total: bucket.total, done: bucket.done, pct: pctOf(bucket.done, bucket.total) };
  });
}

export function buildHabitConsistencySeries(
  dates: LocalDate[],
  habits: HabitLike[],
  logs: HabitLogLike[],
): HabitConsistencyPoint[] {
  const activeIds = new Set(habits.filter((h) => h.isActive !== false).map((h) => h.id));
  const total = activeIds.size;
  const doneByDate = new Map<LocalDate, number>();
  for (const log of logs) {
    if (!log.completed || !activeIds.has(log.habitId)) continue;
    doneByDate.set(log.logDate, (doneByDate.get(log.logDate) ?? 0) + 1);
  }

  return dates.map((date) => {
    const completed = Math.min(doneByDate.get(date) ?? 0, total);
    return { date, completed, total, pct: pctOf(completed, total) };
  });
}

const SCORE_LEVELS = [1, 2, 3, 4, 5] as const;

function groupByScore(
  reviews: ReviewLike[],
  mitByDate: Map<LocalDate, DailyMitPoint>,
  pick: (review: ReviewLike) => number | null,
): ScoreLevelCorrelation[] {
  return SCORE_LEVELS.map((score) => {
    const pcts: number[] = [];
    let totalMit = 0;
    let doneMit = 0;
    for (const review of reviews) {
      if (pick(review) !== score) continue;
      const mit = mitByDate.get(review.reviewDate);
      if (!mit || mit.pct === null) continue;
      pcts.push(mit.pct);
      totalMit += mit.total;
      doneMit += mit.done;
    }
    const avg = avgOf(pcts);
    return {
      score,
      days: pcts.length,
      totalMit,
      doneMit,
      avgMitPct: avg === null ? null : Math.round(avg),
    };
  });
}

export function computeEnergyFocusCorrelation(
  reviews: ReviewLike[],
  mitSeries: DailyMitPoint[],
): EnergyFocusCorrelation {
  const mitByDate = new Map(mitSeries.map((point) => [point.date, point]));
  const byEnergy = groupByScore(reviews, mitByDate, (r) => r.energyScore);
  const byFocus = groupByScore(reviews, mitByDate, (r) => r.focusScore);

  const week = mitSeries.slice(-7);
  const weekDates = new Set(week.map((point) => point.date));
  const weekReviews = reviews.filter((r) => weekDates.has(r.reviewDate));
  const totalMit = week.reduce((sum, point) => sum + point.total, 0);
  const doneMit = week.reduce((sum, point) => sum + point.done, 0);
  const avgEnergy = avgOf(
    weekReviews.map((r) => r.energyScore).filter((s): s is number => s !== null),
  );
  const avgFocus = avgOf(
    weekReviews.map((r) => r.focusScore).filter((s): s is number => s !== null),
  );

  return {
    byEnergy,
    byFocus,
    weekly: {
      from: week[0]?.date ?? null,
      to: week[week.length - 1]?.date ?? null,
      days: week.length,
      totalMit,
      doneMit,
      mitPct: pctOf(doneMit, totalMit),
      reviewDays: weekReviews.length,
      avgEnergy: avgEnergy === null ? null : round1(avgEnergy),
      avgFocus: avgFocus === null ? null : round1(avgFocus),
    },
  };
}
