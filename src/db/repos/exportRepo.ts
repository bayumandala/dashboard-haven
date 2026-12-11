import { nowIso } from "../../lib/dates";
import type { IsoDateTime } from "../../types/domain";
import { getDb } from "../client";

export const EXPORT_TABLES = [
  "projects",
  "tasks",
  "focus_sessions",
  "habits",
  "habit_logs",
  "skill_logs",
  "daily_reviews",
  "email_digests",
  "calendar_events_cache",
  "app_settings",
] as const;

export async function dumpAll(): Promise<{
  format: "haven-export";
  schemaVersion: number;
  exportedAt: IsoDateTime;
  tables: Record<string, unknown[]>;
}> {
  const db = await getDb();
  const tables: Record<string, unknown[]> = {};
  for (const table of EXPORT_TABLES) {
    tables[table] = await db.select<unknown[]>(`SELECT * FROM ${table}`);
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
