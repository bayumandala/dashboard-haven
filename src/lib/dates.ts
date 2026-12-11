import type { IsoDateTime, LocalDate } from "../types/domain";

const pad2 = (n: number): string => String(n).padStart(2, "0");

export function toLocalDate(d: Date): LocalDate {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayLocal(now: Date = new Date()): LocalDate {
  return toLocalDate(now);
}

export function parseLocalDate(ld: LocalDate): Date {
  const parts = ld.split("-");
  if (parts.length !== 3) throw new Error(`Invalid LocalDate: ${ld}`);
  const [year, month, day] = parts.map(Number);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    throw new Error(`Invalid LocalDate: ${ld}`);
  }
  return new Date(year, month - 1, day);
}

export function addDays(ld: LocalDate, n: number): LocalDate {
  const d = parseLocalDate(ld);
  d.setDate(d.getDate() + n);
  return toLocalDate(d);
}

export function localDayBoundsUtc(ld: LocalDate): {
  startUtc: IsoDateTime;
  endUtc: IsoDateTime;
} {
  return {
    startUtc: parseLocalDate(ld).toISOString(),
    endUtc: parseLocalDate(addDays(ld, 1)).toISOString(),
  };
}

export function nowIso(): IsoDateTime {
  return new Date().toISOString();
}

export function formatLongId(ld: LocalDate): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseLocalDate(ld));
}
