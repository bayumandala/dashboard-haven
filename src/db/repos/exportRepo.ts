import { nowIso } from "../../lib/dates";
import type { IsoDateTime } from "../../types/domain";
import { getDb } from "../client";

export const EXPORT_TABLES = [
  "projects",
  "tasks",
  "focus_sessions",
  "habits",
  "habit_logs",
  "habit_subtasks",
  "habit_subtask_logs",
  "skill_logs",
  "daily_reviews",
  "email_digests",
  "calendar_events_cache",
  "app_settings",
] as const;

const SENSITIVE_SETTING_KEYS = new Set(["ics.outlook_url", "ics.google_url"]);

export async function dumpAll(): Promise<{
  format: "haven-export";
  schemaVersion: number;
  exportedAt: IsoDateTime;
  tables: Record<string, unknown[]>;
}> {
  const db = await getDb();
  const tables: Record<string, unknown[]> = {};
  for (const table of EXPORT_TABLES) {
    const rows = await db.select<unknown[]>(`SELECT * FROM ${table}`);
    tables[table] =
      table === "app_settings"
        ? rows.filter((row) => !SENSITIVE_SETTING_KEYS.has(String((row as { key?: unknown }).key ?? "")))
        : rows;
  }
  const rows = await db.select<{ v: number }[]>(
    "SELECT COALESCE(MAX(version),0) AS v FROM schema_migrations",
  );
  return {
    format: "haven-export",
    schemaVersion: Number(rows[0]?.v ?? 0),
    exportedAt: nowIso(),
    tables,
  };
}
