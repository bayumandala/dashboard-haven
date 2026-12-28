import { addDays, parseLocalDate, toLocalDate } from "./dates";
import type {
  Habit,
  HabitGoalOperator,
  HabitLogStatus,
  IsoDateTime,
  LocalDate,
  RoutineTime,
} from "../types/domain";

const ROUTINE_ORDER: readonly RoutineTime[] = ["Pagi", "Siang", "Malam"];
const SHORT_DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;

export function routineBlock(now: Date): RoutineTime {
  const hour = now.getHours();
  if (hour < 11) return "Pagi";
  if (hour < 17) return "Siang";
  return "Malam";
}

export function sortByRoutine<T extends { routineTime: RoutineTime; sortOrder: number }>(
  items: T[],
  current: RoutineTime,
): T[] {
  const currentIdx = ROUTINE_ORDER.indexOf(current);
  return [...items].sort((a, b) => {
    const da = (ROUTINE_ORDER.indexOf(a.routineTime) - currentIdx + 3) % 3;
    const db = (ROUTINE_ORDER.indexOf(b.routineTime) - currentIdx + 3) % 3;
    if (da !== db) return da - db;
    return a.sortOrder - b.sortOrder;
  });
}

export function isoWeekday(ld: LocalDate): number {
  const d = parseLocalDate(ld).getDay();
  return d === 0 ? 7 : d;
}

export function parseWeekdaysConfig(raw: string | null | undefined): number[] {
  if (!raw) return [1, 2, 3, 4, 5, 6, 7];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const days = parsed
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
      if (days.length > 0) return Array.from(new Set(days)).sort((a, b) => a - b);
    }
  } catch {
    // fallback below
  }
  return [1, 2, 3, 4, 5, 6, 7];
}

export function parseIntervalConfig(raw: string | null | undefined): number {
  if (!raw) return 2;
  try {
    const parsed = JSON.parse(raw) as { every?: unknown };
    const every = Number(parsed?.every);
    if (Number.isInteger(every) && every >= 1) return every;
  } catch {
    // fallback below
  }
  return 2;
}

export function isScheduledOnDate(
  habit: Pick<Habit, "frequencyType" | "frequencyConfig" | "startDate" | "endDate" | "createdAt">,
  date: LocalDate,
): boolean {
  if (habit.startDate && date < habit.startDate) return false;
  if (habit.endDate && date > habit.endDate) return false;
  if (habit.frequencyType === "daily" || habit.frequencyType === "days_per_week") return true;
  if (habit.frequencyType === "weekdays") {
    return parseWeekdaysConfig(habit.frequencyConfig).includes(isoWeekday(date));
  }
  if (habit.frequencyType === "interval") {
    const every = parseIntervalConfig(habit.frequencyConfig);
    const anchor = habit.startDate ?? toLocalDate(new Date(habit.createdAt));
    if (date < anchor) return false;
    const diff = Math.round(
      (parseLocalDate(date).getTime() - parseLocalDate(anchor).getTime()) / 86_400_000,
    );
    return diff % every === 0;
  }
  return true;
}

export function evaluateGoalMet(
  value: number | null,
  target: number | null,
  operator: HabitGoalOperator = "at_least",
): boolean {
  if (value === null) return false;
  if (target === null) return value > 0;
  if (operator === "less_than") return value <= target;
  if (operator === "exact") return value === target;
  return value >= target;
}

export function formatFrequencyLabel(
  habit: Pick<Habit, "frequencyType" | "frequencyConfig" | "targetPerWeek">,
): string {
  if (habit.frequencyType === "daily") return "Setiap hari";
  if (habit.frequencyType === "weekdays") {
    const days = parseWeekdaysConfig(habit.frequencyConfig);
    if (days.length === 7) return "Setiap hari";
    return days.map((d) => SHORT_DAYS[d - 1]).join(" · ");
  }
  if (habit.frequencyType === "interval") {
    const every = parseIntervalConfig(habit.frequencyConfig);
    return every === 1 ? "Setiap hari" : `Setiap ${every} hari`;
  }
  return `${habit.targetPerWeek}x / minggu`;
}

export function consistency30(
  habits: { id: string; targetPerWeek: number; createdAt: IsoDateTime }[],
  logs: { habitId: string; logDate: LocalDate; completed: boolean }[],
  today: LocalDate,
): number | null {
  const from = addDays(today, -29);
  const todayMs = parseLocalDate(today).getTime();
  let sumSkor = 0;
  let sumExpected = 0;
  for (const habit of habits) {
    const createdLocal = toLocalDate(new Date(habit.createdAt));
    const diffDays = Math.round((todayMs - parseLocalDate(createdLocal).getTime()) / 86_400_000);
    const days = Math.max(1, Math.min(30, diffDays + 1));
    const expected = (habit.targetPerWeek * days) / 7;
    const done = logs.filter(
      (log) => log.habitId === habit.id && log.completed && log.logDate >= from && log.logDate <= today,
    ).length;
    sumExpected += expected;
    sumSkor += Math.min(done, expected);
  }
  if (sumExpected === 0) return null;
  return Math.round((100 * sumSkor) / sumExpected);
}

export function habitStreaks(
  logs: { habitId: string; logDate: LocalDate; completed: boolean }[],
  today: LocalDate,
): Record<string, number> {
  const byHabit = new Map<string, Set<LocalDate>>();
  for (const log of logs) {
    if (!log.completed || log.logDate > today) continue;
    let dates = byHabit.get(log.habitId);
    if (!dates) {
      dates = new Set<LocalDate>();
      byHabit.set(log.habitId, dates);
    }
    dates.add(log.logDate);
  }

  const streaks: Record<string, number> = {};
  const yesterday = addDays(today, -1);
  for (const [habitId, dates] of byHabit) {
    let cursor: LocalDate | null = dates.has(today)
      ? today
      : dates.has(yesterday)
        ? yesterday
        : null;
    let count = 0;
    while (cursor && dates.has(cursor)) {
      count += 1;
      cursor = addDays(cursor, -1);
    }
    streaks[habitId] = count;
  }
  return streaks;
}

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  totalDone: number;
  totalSkipped: number;
  totalFailed: number;
  rate30: number;
}

export function computeHabitStats(
  habit: Pick<
    Habit,
    "frequencyType" | "frequencyConfig" | "targetPerWeek" | "startDate" | "endDate" | "createdAt"
  >,
  logs: { logDate: LocalDate; completed: boolean; status?: HabitLogStatus }[],
  today: LocalDate,
): HabitStats {
  const byDate = new Map<LocalDate, HabitLogStatus>();
  let totalDone = 0;
  let totalSkipped = 0;
  let totalFailed = 0;
  for (const log of logs) {
    if (log.logDate > today) continue;
    const st: HabitLogStatus = log.status ?? (log.completed ? "done" : "pending");
    byDate.set(log.logDate, st);
    if (st === "done") totalDone += 1;
    else if (st === "skipped") totalSkipped += 1;
    else if (st === "failed") totalFailed += 1;
  }

  const createdDate = habit.startDate ?? toLocalDate(new Date(habit.createdAt));
  const earliestLog = logs.reduce<LocalDate | null>(
    (min, l) => (min === null || l.logDate < min ? l.logDate : min),
    null,
  );
  const startCursor = earliestLog && earliestLog < createdDate ? earliestLog : createdDate;
  const maxSpan = 365;
  const clampedStart =
    addDays(today, -maxSpan) > startCursor ? addDays(today, -maxSpan) : startCursor;

  // Walk forward from clampedStart..today to compute bestStreak and currentStreak
  let running = 0;
  let bestStreak = 0;
  let currentStreak = 0;
  let d = clampedStart;
  while (d <= today) {
    const scheduled = isScheduledOnDate(habit, d);
    const st = byDate.get(d);
    if (st === "done") {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (st === "skipped" || !scheduled) {
      // Skipped or unscheduled days preserve streak without incrementing
    } else if (d < today) {
      // Missed scheduled day in the past resets streak
      running = 0;
    }
    d = addDays(d, 1);
  }
  currentStreak = running;

  // 30-day completion rate
  const from30 = addDays(today, -29);
  const effectiveStart = createdDate > from30 ? createdDate : from30;
  let done30 = 0;
  let skipped30 = 0;
  let scheduled30 = 0;
  let cur = effectiveStart;
  while (cur <= today) {
    const st = byDate.get(cur);
    if (st === "done") done30 += 1;
    if (st === "skipped") skipped30 += 1;
    if (isScheduledOnDate(habit, cur)) scheduled30 += 1;
    cur = addDays(cur, 1);
  }

  let rate30 = 0;
  if (habit.frequencyType === "days_per_week") {
    const spanDays = Math.max(
      1,
      Math.round(
        (parseLocalDate(today).getTime() - parseLocalDate(effectiveStart).getTime()) / 86_400_000,
      ) + 1,
    );
    const expected = Math.max(1, (habit.targetPerWeek * spanDays) / 7 - skipped30);
    rate30 = Math.min(100, Math.round((done30 / expected) * 100));
  } else {
    const denom = Math.max(0, scheduled30 - skipped30);
    rate30 = denom > 0 ? Math.min(100, Math.round((done30 / denom) * 100)) : 0;
  }

  return { currentStreak, bestStreak, totalDone, totalSkipped, totalFailed, rate30 };
}
