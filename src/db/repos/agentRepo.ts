import { nowIso } from "../../lib/dates";
import { getDb } from "../client";
import { newId } from "../id";
import { getSetting, setSetting } from "./settingsRepo";

const ACTIVE_AGENT_PROJECT_KEY = "active_agent_project_id";
const RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export interface AgyQuotaSnapshotInput {
  modelGroup: string;
  windowLabel: string;
  remainingPct: number;
  resetAt: string | null;
}

export interface AgyQuotaSnapshot {
  id: number;
  modelGroup: string;
  windowLabel: string;
  remainingPct: number;
  resetAt: string | null;
  recordedAt: string;
}

export interface AgentProject {
  id: string;
  name: string;
  path: string;
  linkedProjectId: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface QuotaRow {
  id: number;
  model_group: string;
  window_label: string;
  remaining_pct: number;
  reset_at: string | null;
  recorded_at: string;
}

interface AgentProjectRow {
  id: string;
  name: string;
  path: string;
  linked_project_id: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

function mapQuotaRow(row: QuotaRow): AgyQuotaSnapshot {
  return {
    id: row.id,
    modelGroup: row.model_group,
    windowLabel: row.window_label,
    remainingPct: row.remaining_pct,
    resetAt: row.reset_at ?? null,
    recordedAt: row.recorded_at,
  };
}

function mapAgentProjectRow(row: AgentProjectRow): AgentProject {
  return {
    id: row.id,
    name: row.name,
    path: row.path,
    linkedProjectId: row.linked_project_id ?? null,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function deriveProjectName(normalizedPath: string): string {
  const segments = normalizedPath.split("\\").filter(Boolean);
  return segments[segments.length - 1] ?? normalizedPath;
}

export function normalizeRepoPath(rawPath: string): string {
  const normalized = rawPath.trim().replace(/\//g, "\\").replace(/\\+$/, "");
  if (/^[A-Za-z]:$/.test(normalized)) {
    return `${normalized}\\`;
  }
  return normalized;
}

export function shouldSkipQuotaSnapshot(
  latest: { remainingPct: number; resetAt: string | null; recordedAt: string } | null,
  next: AgyQuotaSnapshotInput,
  nowMs: number,
  dedupWindowMs = 15 * 60_000,
): boolean {
  if (!latest) return false;
  if (latest.remainingPct !== Math.round(next.remainingPct)) return false;
  if ((latest.resetAt ?? null) !== (next.resetAt ?? null)) return false;
  const recordedMs = Date.parse(latest.recordedAt);
  if (Number.isNaN(recordedMs)) return false;
  return nowMs - recordedMs < dedupWindowMs;
}

export async function recordAgyQuotaSnapshots(
  items: AgyQuotaSnapshotInput[],
  nowMs = Date.now(),
): Promise<number> {
  if (items.length === 0) return 0;

  const db = await getDb();
  const recordedAt = new Date(nowMs).toISOString();
  let inserted = 0;

  for (const item of items) {
    const modelGroup = item.modelGroup.trim();
    const windowLabel = item.windowLabel.trim();
    if (!modelGroup || !windowLabel) continue;
    if (!Number.isFinite(item.remainingPct)) continue;

    const remainingPct = Math.max(0, Math.min(100, Math.round(item.remainingPct)));
    const resetAt = item.resetAt ?? null;

    const latestRows = await db.select<
      { remaining_pct: number; reset_at: string | null; recorded_at: string }[]
    >(
      `SELECT remaining_pct, reset_at, recorded_at
       FROM agy_quota_snapshots
       WHERE model_group = $1 AND window_label = $2
       ORDER BY recorded_at DESC, id DESC
       LIMIT 1`,
      [modelGroup, windowLabel],
    );

    const latest = latestRows[0]
      ? {
          remainingPct: latestRows[0].remaining_pct,
          resetAt: latestRows[0].reset_at ?? null,
          recordedAt: latestRows[0].recorded_at,
        }
      : null;

    if (
      shouldSkipQuotaSnapshot(
        latest,
        { modelGroup, windowLabel, remainingPct, resetAt },
        nowMs,
      )
    ) {
      continue;
    }

    await db.execute(
      `INSERT INTO agy_quota_snapshots
         (model_group, window_label, remaining_pct, reset_at, recorded_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [modelGroup, windowLabel, remainingPct, resetAt, recordedAt],
    );
    inserted += 1;
  }

  const cutoffIso = new Date(nowMs - RETENTION_DAYS * DAY_MS).toISOString();
  await db.execute(
    "DELETE FROM agy_quota_snapshots WHERE recorded_at < $1 AND lower(window_label) != 'weekly'",
    [cutoffIso],
  );

  return inserted;
}

export async function listAgyQuotaSnapshots(
  hoursBack?: number | null,
): Promise<AgyQuotaSnapshot[]> {
  const db = await getDb();
  if (hoursBack != null && Number.isFinite(hoursBack) && hoursBack > 0) {
    const sinceIso = new Date(Date.now() - hoursBack * HOUR_MS).toISOString();
    const rows = await db.select<QuotaRow[]>(
      `SELECT id, model_group, window_label, remaining_pct, reset_at, recorded_at
       FROM agy_quota_snapshots
       WHERE recorded_at >= $1
       ORDER BY recorded_at ASC, id ASC`,
      [sinceIso],
    );
    return rows.map(mapQuotaRow);
  }
  const rows = await db.select<QuotaRow[]>(
    `SELECT id, model_group, window_label, remaining_pct, reset_at, recorded_at
     FROM agy_quota_snapshots
     ORDER BY recorded_at ASC, id ASC`,
  );
  return rows.map(mapQuotaRow);
}

export async function listAgentProjects(): Promise<AgentProject[]> {
  const db = await getDb();
  const rows = await db.select<AgentProjectRow[]>(
    `SELECT id, name, path, linked_project_id, sort_order, created_at, updated_at
     FROM agent_projects
     ORDER BY sort_order ASC, created_at ASC`,
  );
  return rows.map(mapAgentProjectRow);
}

export async function addAgentProject(input: {
  path: string;
  name?: string;
  linkedProjectId?: string | null;
}): Promise<AgentProject> {
  const normalizedPath = normalizeRepoPath(input.path);
  if (!normalizedPath) {
    throw new Error("Repository path cannot be empty");
  }

  const db = await getDb();
  const existing = await db.select<AgentProjectRow[]>(
    `SELECT id, name, path, linked_project_id, sort_order, created_at, updated_at
     FROM agent_projects
     WHERE path = $1 COLLATE NOCASE
     LIMIT 1`,
    [normalizedPath],
  );
  if (existing[0]) {
    return mapAgentProjectRow(existing[0]);
  }

  const maxRows = await db.select<{ max_order: number | null }[]>(
    "SELECT MAX(sort_order) AS max_order FROM agent_projects",
  );
  const sortOrder = maxRows[0]?.max_order != null ? maxRows[0].max_order + 1 : 0;
  const name = (input.name?.trim() || deriveProjectName(normalizedPath)).slice(0, 200);
  const id = newId();
  const timestamp = nowIso();
  const linkedProjectId = input.linkedProjectId ?? null;

  await db.execute(
    `INSERT INTO agent_projects
       (id, name, path, linked_project_id, sort_order, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, name, normalizedPath, linkedProjectId, sortOrder, timestamp, timestamp],
  );

  return {
    id,
    name,
    path: normalizedPath,
    linkedProjectId,
    sortOrder,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export async function removeAgentProject(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM agent_projects WHERE id = $1", [id]);
}

export async function reorderAgentProjects(orderedIds: string[]): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  for (const [index, id] of orderedIds.entries()) {
    await db.execute("UPDATE agent_projects SET sort_order = $2, updated_at = $3 WHERE id = $1", [
      id,
      index + 1,
      now,
    ]);
  }
}

export async function getActiveAgentProjectId(): Promise<string | null> {
  const value = await getSetting(ACTIVE_AGENT_PROJECT_KEY);
  return value && value.length > 0 ? value : null;
}

export async function setActiveAgentProjectId(id: string | null): Promise<void> {
  await setSetting(ACTIVE_AGENT_PROJECT_KEY, id ?? "");
}
