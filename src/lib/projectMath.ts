import { parseLocalDate } from "./dates";
import type { LocalDate } from "../types/domain";

export function swapProjectIds(ids: readonly string[], fromId: string, toId: string): string[] {
  const next = [...ids];
  if (fromId === toId) return next;
  const fromIndex = next.indexOf(fromId);
  const toIndex = next.indexOf(toId);
  if (fromIndex === -1 || toIndex === -1) return next;
  [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
  return next;
}

export function progressPct(done: number, total: number): number {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

export function deadlineLabel(
  deadline: LocalDate | null,
  today: LocalDate,
): { text: string; tone: "muted" | "warn" | "danger" } | null {
  if (!deadline) return null;
  const n = Math.round(
    (parseLocalDate(deadline).getTime() - parseLocalDate(today).getTime()) / 86_400_000,
  );
  if (n > 7) return { text: `D-${n}`, tone: "muted" };
  if (n >= 1) return { text: `D-${n}`, tone: "warn" };
  if (n === 0) return { text: "Hari ini", tone: "warn" };
  return { text: `Lewat ${Math.abs(n)} hari`, tone: "danger" };
}
