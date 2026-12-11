import { addDays, parseLocalDate, toLocalDate } from "./dates";
import type { IsoDateTime, LocalDate, RoutineTime } from "../types/domain";

const ROUTINE_ORDER: readonly RoutineTime[] = ["Pagi", "Siang", "Malam"];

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
