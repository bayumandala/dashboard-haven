import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { invalidate } from "../../app/queryClient";
import { closeDb, initDb } from "../../db/client";
import { getSetting, setSetting } from "../../db/repos/settingsRepo";
import { nowIso, todayLocal } from "../../lib/dates";
import type { AppPaths, BackupResult } from "../../types/ipc";

export type BackupReason = "auto" | "manual" | "close-day" | "pre-migration";

export type BackupOutcome =
  | { status: "ok"; path: string; removed: string[] }
  | { status: "not_configured" }
  | { status: "error"; code: string; message: string };

export function backupErrorMessage(code: string): string {
  const [base, ...rest] = code.split(":");
  const detail = rest.join(":");
  switch (base) {
    case "BACKUP_DIR_NOT_FOUND":
      return "Folder backup tidak ditemukan (OneDrive offline/terhapus?)";
    case "INVALID_DATE":
      return "Tanggal backup tidak valid";
    case "VACUUM_FAILED":
      return detail
        ? `Gagal membuat snapshot database: ${detail}`
        : "Gagal membuat snapshot database";
    case "INTEGRITY_FAILED":
      return detail
        ? `Snapshot backup rusak: ${detail}`
        : "Snapshot backup rusak";
    case "RESTORE_FILE_NOT_FOUND":
      return "File backup tidak ditemukan";
    case "RESTORE_INVALID_EXTENSION":
      return "File backup harus berekstensi .db";
    case "IO":
      return detail
        ? `Gagal menulis file backup: ${detail}`
        : "Gagal menulis file backup";
    default:
      return `Backup gagal: ${code}`;
  }
}

export async function runBackup(
  _reason: BackupReason,
): Promise<BackupOutcome> {
  const dir = await getSetting("backup.dir");
  if (!dir) {
    return { status: "not_configured" };
  }
  const keepRaw = await getSetting("backup.keep");
  const parsedKeep = keepRaw ? Number.parseInt(keepRaw, 10) : NaN;
  const keep =
    Number.isInteger(parsedKeep) && parsedKeep > 0 ? parsedKeep : 7;

  try {
    const result = await invoke<BackupResult>("backup_database", {
      destDir: dir,
      dateStamp: todayLocal(),
      keep,
    });
    await setSetting("backup.last_at", nowIso());
    await setSetting("backup.last_status", "ok");
    await setSetting("backup.last_path", result.path);
    invalidate.settings();
    return { status: "ok", path: result.path, removed: result.removed };
  } catch (err) {
    const code = String(err);
    await setSetting("backup.last_at", nowIso());
    await setSetting("backup.last_status", `error:${code}`);
    invalidate.settings();
    return { status: "error", code, message: backupErrorMessage(code) };
  }
}

function normalizePath(p: string): string {
  return p.replace(/[\\/]+$/, "").toLowerCase();
}

/** Pilih folder backup di luar folder data aktif. Return null jika dibatalkan. */
export async function chooseBackupDir(): Promise<string | null> {
  const picked = await open({
    directory: true,
    title: "Pilih folder backup (mis. OneDrive/Google Drive lokal)",
  });
  if (typeof picked !== "string") {
    return null;
  }
  const paths = await invoke<AppPaths>("get_app_paths");
  if (normalizePath(picked) === normalizePath(paths.dataDir)) {
    throw new Error("Pilih folder di luar folder data aktif");
  }
  await setSetting("backup.dir", picked);
  invalidate.settings();
  return picked;
}

export async function restoreDatabase(
  sourcePath: string,
): Promise<string> {
  await closeDb();
  try {
    return await invoke<string>("restore_database", { sourcePath });
  } catch (err) {
    await initDb();
    throw err;
  }
}
