import type { RawEmail } from "./integrations";

export interface OutlookFetchResult {
  status: "ok" | "outlook_not_running" | "error";
  emails: RawEmail[];
  message: string | null;
}

export interface AppPaths {
  dataDir: string;
  dbPath: string;
}

export interface RuntimeStatus {
  globalShortcutRegistered: boolean;
  globalShortcutError: string | null;
}

export interface TimerSyncPayload {
  status: "idle" | "running" | "paused";
  sessionId: string | null;
  endMs: number | null;
  remainingMs: number | null;
  label: string;
}

export interface BackupResult {
  path: string;
  sizeBytes: number;
  removed: string[];
}

/** Provider AI BYOK. API key disimpan di Windows Credential Manager (Rust), tidak pernah ke WebView/SQLite. */
export type AiProvider = "gemini" | "openai";

/** Kontrak M3: tipe saja, implementasi di M3. */
export interface RestoreResult {
  restoredFrom: string;
  preRestoreBackup: string;
}
