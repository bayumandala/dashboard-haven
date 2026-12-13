import type { ActivityHeatmapDay, ActivitySourceFilter } from "../types/ipc";
import type { TaskRunRow } from "./agentFormat";

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatmapCell {
  date: string;
  inFuture: boolean;
  score: number;
  level: HeatmapLevel;
  day: ActivityHeatmapDay;
}

export interface HeatmapMonthLabel {
  weekIndex: number;
  label: string;
}

export interface HeatmapGridModel {
  weeks: HeatmapCell[][];
  monthLabels: HeatmapMonthLabel[];
  activeDays: number;
  totalScore: number;
  currentStreak: number;
}

const MONTH_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/** Fallback sekaligus lantai minimum ambang level per filter. */
const LEVEL_FLOORS: Record<ActivitySourceFilter, [number, number, number]> = {
  all: [10, 30, 75],
  haven: [10, 30, 60],
  opencode: [10, 30, 80],
  agy: [10, 30, 75],
};

function numberOrZero(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function computeActivityScore(
  day: ActivityHeatmapDay,
  source: ActivitySourceFilter,
): number {
  const haven = numberOrZero(day.havenTasks);
  const messages = numberOrZero(day.opencodeMessages);
  const agy = numberOrZero(day.agySteps);

  switch (source) {
    case "haven":
      return haven * 10;
    case "opencode":
      return messages * 1;
    case "agy":
      return agy * 0.5;
    case "all":
    default:
      return haven * 10 + messages * 1 + agy * 0.5;
  }
}

export function computeScoreLevel(
  score: number,
  thresholds: [number, number, number],
): HeatmapLevel {
  if (!(score > 0) || !Number.isFinite(score)) return 0;
  const [t1, t2, t3] = thresholds;
  if (score <= t1) return 1;
  if (score <= t2) return 2;
  if (score <= t3) return 3;
  return 4;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const pos = p * (sorted.length - 1);
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (pos - lower);
}

export function computeLevelThresholds(
  activeScores: number[],
  source: ActivitySourceFilter,
): [number, number, number] {
  const floor = LEVEL_FLOORS[source];
  const scores = activeScores
    .filter((score) => Number.isFinite(score) && score > 0)
    .sort((a, b) => a - b);

  if (scores.length < 4) {
    return [floor[0], floor[1], floor[2]];
  }

  const t1 = Math.max(percentile(scores, 0.25), floor[0]);
  const t2 = Math.max(percentile(scores, 0.5), floor[1], t1);
  const t3 = Math.max(percentile(scores, 0.75), floor[2], t2);
  return [t1, t2, t3];
}

function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function emptyDay(date: string): ActivityHeatmapDay {
  return {
    date,
    opencodeMessages: 0,
    opencodeTokens: 0,
    opencodeCost: 0,
    havenTasks: 0,
    agySteps: 0,
    agyFallbackUsed: false,
  };
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function computeCurrentStreak(
  scoreByDate: Map<string, number>,
  today: Date,
): number {
  let cursor = today;
  if (!((scoreByDate.get(formatDateKey(today)) ?? 0) > 0)) {
    cursor = addDays(today, -1);
  }

  let streak = 0;
  while ((scoreByDate.get(formatDateKey(cursor)) ?? 0) > 0) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function buildHeatmapGrid(
  days: ActivityHeatmapDay[],
  source: ActivitySourceFilter,
  weekCount: number,
  today: Date = new Date(),
): HeatmapGridModel {
  const safeWeeks = Math.max(1, Math.min(52, Math.floor(weekCount)));
  const byDate = new Map<string, ActivityHeatmapDay>();
  for (const day of days) {
    byDate.set(day.date, day);
  }

  // Index 0 = Senin .. 6 = Minggu.
  const weekday = (today.getDay() + 6) % 7;
  const currentMonday = addDays(today, -weekday);
  const start = addDays(currentMonday, -(safeWeeks - 1) * 7);

  const weeks: HeatmapCell[][] = [];
  const allCells: HeatmapCell[] = [];

  for (let week = 0; week < safeWeeks; week += 1) {
    const column: HeatmapCell[] = [];
    for (let row = 0; row < 7; row += 1) {
      const cellDate = addDays(start, week * 7 + row);
      const dateKey = formatDateKey(cellDate);
      const inFuture = cellDate.getTime() > addDays(today, 0).getTime();
      const day = byDate.get(dateKey) ?? emptyDay(dateKey);
      const score = inFuture ? 0 : computeActivityScore(day, source);
      column.push({ date: dateKey, inFuture, score, level: 0, day });
    }
    weeks.push(column);
    allCells.push(...column);
  }

  const activeScores = allCells
    .filter((cell) => !cell.inFuture && cell.score > 0)
    .map((cell) => cell.score);
  const thresholds = computeLevelThresholds(activeScores, source);

  const todayStart = addDays(today, 0);
  const todayKey = formatDateKey(todayStart);
  const fullScoreByDate = new Map<string, number>();
  for (const day of days) {
    if (day.date <= todayKey) {
      fullScoreByDate.set(day.date, computeActivityScore(day, source));
    }
  }

  let activeDays = 0;
  let totalScore = 0;
  for (const cell of allCells) {
    if (cell.inFuture) {
      cell.level = 0;
      continue;
    }
    cell.level = computeScoreLevel(cell.score, thresholds);
    if (cell.score > 0) {
      activeDays += 1;
    }
    totalScore += cell.score;
  }

  const rawMonthLabels: HeatmapMonthLabel[] = [];
  let lastMonth = -1;
  weeks.forEach((column, weekIndex) => {
    const first = column[0];
    if (!first) return;
    const month = Number(first.date.slice(5, 7)) - 1;
    if (month !== lastMonth) {
      rawMonthLabels.push({ weekIndex, label: MONTH_SHORT_ID[month] ?? "" });
      lastMonth = month;
    }
  });
  if (
    rawMonthLabels.length >= 2 &&
    rawMonthLabels[1].weekIndex - rawMonthLabels[0].weekIndex < 2
  ) {
    rawMonthLabels.shift();
  }
  const monthLabels: HeatmapMonthLabel[] = [];
  for (const item of rawMonthLabels) {
    const prev = monthLabels[monthLabels.length - 1];
    if (!prev || item.weekIndex - prev.weekIndex >= 2) {
      monthLabels.push(item);
    }
  }

  return {
    weeks,
    monthLabels,
    activeDays,
    totalScore,
    currentStreak: computeCurrentStreak(fullScoreByDate, todayStart),
  };
}

export function toLocalDateKey(
  isoOrMs: string | number | null | undefined,
): string | null {
  if (isoOrMs === null || isoOrMs === undefined) return null;
  const date = new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return null;
  return formatDateKey(date);
}

export function taskRunMatchesDate(
  row: Pick<TaskRunRow, "finishedAt" | "startedAt">,
  dateKey: string | null,
): boolean {
  if (dateKey === null) return true;
  return toLocalDateKey(row.finishedAt ?? row.startedAt) === dateKey;
}
