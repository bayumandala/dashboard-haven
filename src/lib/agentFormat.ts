import type { AgentTelemetryResponse } from "../types/ipc";

const EM_DASH = "—";

export function formatCompactTokens(n: number): string {
  if (!Number.isFinite(n) || n === 0) return "0";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs < 1000) return `${sign}${Math.round(abs)}`;

  const units = ["K", "M", "B", "T"];
  let value = abs;
  let unitIndex = -1;
  while (value >= 1000 && unitIndex < units.length - 1) {
    value /= 1000;
    unitIndex += 1;
  }
  const trimmed = Number.parseFloat(value.toFixed(2));
  return `${sign}${trimmed}${units[unitIndex]}`;
}

export function formatUsd(cost: number): string {
  if (!Number.isFinite(cost) || cost === 0) return "$0.00";
  if (Math.abs(cost) < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
}

export function formatDurationSec(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return EM_DASH;
  const s = Math.max(0, sec);
  if (s < 60) return `${s.toFixed(1)} dtk`;
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  return `${mins}m ${secs}d`;
}

export function formatRelativeTime(
  isoOrMs: string | number | null | undefined,
  nowMs = Date.now(),
): string {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === "") return EM_DASH;

  let targetMs: number;
  if (typeof isoOrMs === "number") {
    targetMs = isoOrMs;
  } else {
    targetMs = /^-?\d+(\.\d+)?$/.test(isoOrMs.trim())
      ? Number(isoOrMs)
      : Date.parse(isoOrMs);
  }
  if (!Number.isFinite(targetMs) || Number.isNaN(targetMs)) return EM_DASH;

  const diffSec = Math.max(0, (nowMs - targetMs) / 1000);
  if (diffSec < 5) return "baru saja";
  if (diffSec < 60) return `${Math.floor(diffSec)} dtk lalu`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  return `${Math.floor(diffSec / 86400)} hr lalu`;
}

export interface ParsedLogRow {
  index: number;
  tag: "RELAY_EVENT" | "OUT" | "ERR" | "SYS";
  message: string;
  raw: string;
  isRelayEvent: boolean;
}

const PREFIX_RE = /^\[(OUT|ERR|RELAY_EVENT|SYS)\]\s*/;

export function parseLogLines(lines: string[], onlyRelayEvents = false): ParsedLogRow[] {
  const rows: ParsedLogRow[] = [];
  lines.forEach((raw, i) => {
    const isRelayEvent = raw.includes("[RELAY_EVENT]");
    if (onlyRelayEvents && !isRelayEvent) return;

    let message = raw.replace(/^\s+/, "");
    let tag: ParsedLogRow["tag"] = "SYS";
    if (isRelayEvent) {
      tag = "RELAY_EVENT";
    } else if (message.startsWith("[OUT]")) {
      tag = "OUT";
    } else if (message.startsWith("[ERR]")) {
      tag = "ERR";
    }

    let match: RegExpExecArray | null;
    while ((match = PREFIX_RE.exec(message)) !== null) {
      message = message.slice(match[0].length);
    }

    rows.push({ index: i + 1, tag, message, raw, isRelayEvent });
  });
  return rows;
}

export interface AgentCardViewModel {
  key: string;
  title: string;
  role: string;
  displayState: string;
  activeTaskId: string | null;
  activity: string;
  currentRetry: number;
  elapsedSec: number | null;
  lastTaskId: string | null;
  lastVerdict: string | null;
  lastFinishedAt: string | null;
  lastDurationSec: number | null;
  lastRetryCount: number | null;
}

const DEFAULT_AGENT_KEYS = ["relay", "worker-coder", "worker-tester", "agy-neon"] as const;

const AGENT_META: Record<string, { title: string; role: string }> = {
  relay: { title: "Relay", role: "Router & Telemetry" },
  "worker-coder": { title: "Worker Coder", role: "Implementasi Kode" },
  "worker-tester": { title: "Worker Tester", role: "Audit QA & Diff" },
  "agy-neon": { title: "AGY Neon", role: "Architect & Gatekeeper" },
};

const ACTIVE_STATES = new Set(["WORKING", "RETRYING", "WAITING_SUBAGENT", "WAITING_OPENCODE"]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function strField(rec: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const v = rec[key];
    if (typeof v === "string" && v.length > 0) return v;
    if (typeof v === "number") return String(v);
  }
  return null;
}

function numField(rec: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const v = rec[key];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

function toCard(
  key: string,
  entry: Record<string, unknown> | null,
  isStale: boolean,
): AgentCardViewModel {
  const meta = AGENT_META[key] ?? { title: key, role: "Subagent" };
  const rawState = (entry ? strField(entry, ["state"]) : null) ?? "STANDBY";
  const displayState = rawState.toUpperCase();
  const activeTaskId = entry ? strField(entry, ["active_task_id", "activeTaskId"]) : null;
  const isInterrupted = isStale && ACTIVE_STATES.has(displayState);

  return {
    key,
    title: meta.title,
    role: meta.role,
    displayState: isInterrupted ? "INTERRUPTED" : displayState,
    activeTaskId,
    activity: isInterrupted
      ? `Terhenti mendadak saat mengerjakan ${activeTaskId ?? "-"}.`
      : ((entry ? strField(entry, ["current_activity", "currentActivity"]) : null) ?? "Standby"),
    currentRetry: (entry ? numField(entry, ["current_retry", "currentRetry"]) : null) ?? 0,
    elapsedSec: entry ? numField(entry, ["elapsed_sec", "elapsedSec"]) : null,
    lastTaskId: entry ? strField(entry, ["last_task_id", "lastTaskId"]) : null,
    lastVerdict: entry ? strField(entry, ["last_verdict", "lastVerdict"]) : null,
    lastFinishedAt: entry ? strField(entry, ["last_finished_at", "lastFinishedAt"]) : null,
    lastDurationSec: entry ? numField(entry, ["last_duration_sec", "lastDurationSec"]) : null,
    lastRetryCount: entry ? numField(entry, ["last_retry_count", "lastRetryCount"]) : null,
  };
}

export function extractAgentCards(
  telemetry: AgentTelemetryResponse | null | undefined,
): AgentCardViewModel[] {
  const agents = asRecord(asRecord(telemetry?.agentStates)?.agents);
  const isStale = telemetry?.isStale ?? false;

  const keys: string[] = [...DEFAULT_AGENT_KEYS];
  if (agents) {
    for (const key of Object.keys(agents)) {
      if (!keys.includes(key)) keys.push(key);
    }
  }

  return keys.map((key) => toCard(key, agents ? asRecord(agents[key]) : null, isStale));
}

export interface TaskRunRow {
  taskFile: string;
  taskName: string;
  status: string;
  relayStatus: string;
  durationSec: number | null;
  gitDeltaCount: number;
  finishedAt: string | null;
  startedAt: string | null;
}

function stemOf(taskFile: string): string {
  const base = taskFile.split(/[\\/]/).pop() ?? taskFile;
  return base.replace(/\.[^.]+$/, "") || base;
}

export function extractTaskRuns(
  taskRuns: Record<string, unknown> | null | undefined,
): TaskRunRow[] {
  if (!taskRuns) return [];

  const rows: TaskRunRow[] = [];
  for (const [taskFile, value] of Object.entries(taskRuns)) {
    const rec = asRecord(value);
    if (!rec) continue;
    rows.push({
      taskFile,
      taskName: strField(rec, ["task_id", "taskId", "task_name", "taskName"]) ?? stemOf(taskFile),
      status: strField(rec, ["status", "verdict"]) ?? "-",
      relayStatus: strField(rec, ["relay_status", "relayStatus"]) ?? "-",
      durationSec: numField(rec, ["duration_sec", "durationSec"]),
      gitDeltaCount: numField(rec, ["git_delta_count", "gitDeltaCount"]) ?? 0,
      finishedAt: strField(rec, ["finished_at", "finishedAt"]),
      startedAt: strField(rec, ["started_at", "startedAt"]),
    });
  }

  const sortMs = (row: TaskRunRow): number => {
    const raw = row.finishedAt ?? row.startedAt;
    if (!raw) return -Infinity;
    const ms = Date.parse(raw);
    return Number.isNaN(ms) ? -Infinity : ms;
  };
  rows.sort((a, b) => {
    const ma = sortMs(a);
    const mb = sortMs(b);
    if (ma === mb) return 0;
    return mb - ma;
  });
  return rows;
}
