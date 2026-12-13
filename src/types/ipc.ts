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

export interface OpenCodeDailyPoint {
  date: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  messageCount: number;
}

export interface OpenCodeDailyStatsResponse {
  status: "ok" | "missing" | "schema_unsupported" | "error";
  dbPath: string | null;
  schemaSource: string | null;
  days: OpenCodeDailyPoint[];
  error: string | null;
}

export interface GitCommitInfo {
  hash: string;
  shortHash: string;
  subject: string;
  author: string;
  committedAt: string;
}

export interface GitRepoStatus {
  path: string;
  isGitRepo: boolean;
  currentBranch: string;
  localBranches: string[];
  ahead: number;
  behind: number;
  stagedCount: number;
  unstagedCount: number;
  untrackedCount: number;
  isDirty: boolean;
  recentCommits: GitCommitInfo[];
  totalCommitCount: number;
  latestTag: string | null;
  commitsSinceTag: number;
  repoSizeBytes: number;
  lastFetchedMs: number | null;
  error: string | null;
}

export interface GitFetchResult {
  path: string;
  ok: boolean;
  lastFetchedMs: number | null;
  error: string | null;
}

export interface AgentTelemetryResponse {
  hasTmpDir: boolean;
  hasTelemetry: boolean;
  isRunning: boolean;
  isStale: boolean;
  staleReason: string | null;
  agentStates: Record<string, unknown> | null;
  liveStatus: Record<string, unknown> | null;
  taskRuns: Record<string, unknown> | null;
  activeLogSource: "live_stream" | "last_run" | "none";
  logLines: string[];
}

export type ActivitySourceFilter = "all" | "agy" | "opencode" | "haven";

export interface ActivityHeatmapDay {
  date: string;
  opencodeMessages: number;
  opencodeTokens: number;
  opencodeCost: number;
  havenTasks: number;
  agySteps: number;
  agyFallbackUsed: boolean;
}

export interface ActivityHeatmapResponse {
  days: ActivityHeatmapDay[];
  agySource: "transcripts" | "quota_fallback" | "none";
  opencodeStatus: "ok" | "missing" | "schema_unsupported" | "error";
  projectsScanned: number;
  updatedAt: string;
}
