import type { LocalDate } from "../types/domain";
import { addDays, parseLocalDate, toLocalDate } from "./dates";

export const WEEKDAY_LABELS_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;

export function buildMonthGrid(
  year: number,
  month0: number,
): { date: LocalDate; inMonth: boolean }[] {
  const firstOfMonth = new Date(year, month0, 1);
  const start = addDays(toLocalDate(firstOfMonth), -firstOfMonth.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(start, i);
    return { date, inMonth: parseLocalDate(date).getMonth() === month0 };
  });
}
