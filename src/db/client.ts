import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import { nowIso } from "../lib/dates";
import type { AppPaths } from "../types/ipc";
import { runMigrations } from "./migrate";

export interface DbHealth {
  dbPath: string;
  journalMode: string;
  foreignKeys: number;
  busyTimeout: number;
  schemaVersion: number;
}

export class DbConfigError extends Error {
  readonly dbPath: string;
  readonly journalMode: string;
  readonly foreignKeys: number;
  readonly busyTimeout: number;

  constructor(
    message: string,
    details: { dbPath: string; journalMode: string; foreignKeys: number; busyTimeout: number },
  ) {
    super(message);
    this.name = "DbConfigError";
    this.dbPath = details.dbPath;
    this.journalMode = details.journalMode;
    this.foreignKeys = details.foreignKeys;
    this.busyTimeout = details.busyTimeout;
  }
}

let dbInstance: Database | null = null;

async function seedDefaultSettings(db: Database): Promise<void> {
  const now = nowIso();
  const defaults: [string, string][] = [
    ["timer.default_minutes", "25"],
    ["timer.mute_chime", "0"],
    ["timer.state", "null"],
    ["backup.keep", "7"],
  ];
  for (const [key, value] of defaults) {
    await db.execute(
      "INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES ($1, $2, $3)",
      [key, value, now],
    );
  }
}

function firstPragmaValue(row: Record<string, unknown> | undefined): unknown {
  if (!row) return undefined;
  return Object.values(row)[0];
}

export async function initDb(): Promise<DbHealth> {
  const paths = await invoke<AppPaths>("get_app_paths");
  const db = await Database.load("sqlite:" + paths.dbPath);

  try {
    await db.execute("PRAGMA journal_mode = WAL");

    const journalRows = await db.select<Record<string, unknown>[]>("PRAGMA journal_mode");
    const fkRows = await db.select<Record<string, unknown>[]>("PRAGMA foreign_keys");
    const busyRows = await db.select<Record<string, unknown>[]>("PRAGMA busy_timeout");

    const journalMode = String(firstPragmaValue(journalRows[0]) ?? "");
    const foreignKeys = Number(firstPragmaValue(fkRows[0]) ?? NaN);
    const busyTimeout = Number(firstPragmaValue(busyRows[0]) ?? NaN);

    if (journalMode.toLowerCase() !== "wal" || foreignKeys !== 1 || !(busyTimeout >= 5000)) {
      throw new DbConfigError(
        `Konfigurasi DB tidak valid: journal_mode=${journalMode || "(kosong)"}, foreign_keys=${foreignKeys}, busy_timeout=${busyTimeout}`,
        { dbPath: paths.dbPath, journalMode, foreignKeys, busyTimeout },
      );
    }

    const schemaVersion = await runMigrations(db);
    await seedDefaultSettings(db);
    dbInstance = db;

    return { dbPath: paths.dbPath, journalMode, foreignKeys, busyTimeout, schemaVersion };
  } catch (err) {
    await db.close().catch(() => {});
    throw err;
  }
}

export async function getDb(): Promise<Database> {
  if (!dbInstance) throw new Error("DB belum diinisialisasi. Panggil initDb() terlebih dahulu.");
  return dbInstance;
}

export async function closeDb(): Promise<void> {
  if (!dbInstance) return;
  await dbInstance.close();
  dbInstance = null;
}
