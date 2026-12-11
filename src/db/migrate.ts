import type Database from "@tauri-apps/plugin-sql";
import { nowIso } from "../lib/dates";
import { MIGRATIONS } from "./migrations";

export class MigrationError extends Error {
  readonly version: number;
  readonly cause: unknown;

  constructor(version: number, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(`Migration ${version} failed: ${detail}`);
    this.name = "MigrationError";
    this.version = version;
    this.cause = cause;
  }
}

export async function runMigrations(db: Database): Promise<number> {
  await db.execute(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const rows = await db.select<{ v: number }[]>(
    "SELECT COALESCE(MAX(version),0) AS v FROM schema_migrations",
  );
  let current = Number(rows[0]?.v ?? 0);

  const pending = MIGRATIONS.filter((m) => m.version > current).sort(
    (a, b) => a.version - b.version,
  );

  for (const migration of pending) {
    try {
      await db.execute(
        `BEGIN;\n${migration.sql}\nINSERT INTO schema_migrations(version, applied_at) VALUES (${migration.version}, '${nowIso()}');\nCOMMIT;`,
      );
      current = migration.version;
    } catch (cause) {
      try {
        await db.execute("ROLLBACK");
      } catch {
        // abaikan error rollback
      }
      throw new MigrationError(migration.version, cause);
    }
  }

  return current;
}
