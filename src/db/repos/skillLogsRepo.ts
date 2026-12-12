import { getDb } from "../client";
import { newId } from "../id";
import { nowIso } from "../../lib/dates";
import type { ID, IsoDateTime, LocalDate, SkillLog } from "../../types/domain";

export interface SkillLogInput {
  topic: string;
  sourceMaterial?: string | null;
  durationMinutes?: number;
  keyTakeaway?: string | null;
  logDate: LocalDate;
}

export type CreateSkillLogInput = SkillLogInput;

interface SkillLogRow {
  id: ID;
  topic: string;
  source_material: string | null;
  duration_minutes: number;
  key_takeaway: string | null;
  log_date: LocalDate;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
}

export function rowToSkillLog(row: SkillLogRow): SkillLog {
  return {
    id: row.id,
    topic: row.topic,
    sourceMaterial: row.source_material,
    durationMinutes: row.duration_minutes,
    keyTakeaway: row.key_takeaway,
    logDate: row.log_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SKILL_LOG_COLUMNS =
  "id, topic, source_material, duration_minutes, key_takeaway, log_date, created_at, updated_at";

async function getSkillLogById(id: ID): Promise<SkillLog> {
  const db = await getDb();
  const rows = await db.select<SkillLogRow[]>(
    `SELECT ${SKILL_LOG_COLUMNS} FROM skill_logs WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  const row = rows[0];
  if (!row) throw new Error("Log keterampilan tidak ditemukan");
  return rowToSkillLog(row);
}

export async function listSkillLogs(limit?: number): Promise<SkillLog[]> {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit as number)) : 50;
  const db = await getDb();
  const rows = await db.select<SkillLogRow[]>(
    `SELECT ${SKILL_LOG_COLUMNS} FROM skill_logs
     WHERE deleted_at IS NULL
     ORDER BY log_date DESC, created_at DESC
     LIMIT ${safeLimit}`,
  );
  return rows.map(rowToSkillLog);
}

export async function createSkillLog(input: SkillLogInput): Promise<SkillLog> {
  const topic = input.topic.trim();
  if (!topic) throw new Error("Topik wajib diisi");
  const sourceMaterial = input.sourceMaterial?.trim() ? input.sourceMaterial.trim() : null;
  const keyTakeaway = input.keyTakeaway?.trim() ? input.keyTakeaway.trim() : null;
  const durationMinutes = Number.isFinite(input.durationMinutes)
    ? Math.max(0, Math.floor(input.durationMinutes as number))
    : 0;
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO skill_logs (id, topic, source_material, duration_minutes, key_takeaway, log_date, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $7, NULL)`,
    [id, topic, sourceMaterial, durationMinutes, keyTakeaway, input.logDate, now],
  );
  return getSkillLogById(id);
}

export async function softDeleteSkillLog(id: ID): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE skill_logs SET deleted_at = $2, updated_at = $2 WHERE id = $1 AND deleted_at IS NULL",
    [id, now],
  );
}

export async function listDeletedSkillLogs(): Promise<
  (SkillLog & { deletedAt: IsoDateTime })[]
> {
  const db = await getDb();
  const rows = await db.select<(SkillLogRow & { deleted_at: IsoDateTime })[]>(
    `SELECT ${SKILL_LOG_COLUMNS}, deleted_at FROM skill_logs
     WHERE deleted_at IS NOT NULL
     ORDER BY deleted_at DESC`,
  );
  return rows.map((row) => ({ ...rowToSkillLog(row), deletedAt: row.deleted_at }));
}

export async function restoreSkillLog(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE skill_logs SET deleted_at = NULL, updated_at = $2 WHERE id = $1 AND deleted_at IS NOT NULL",
    [id, nowIso()],
  );
}

export async function permanentDeleteSkillLog(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM skill_logs WHERE id = $1 AND deleted_at IS NOT NULL", [id]);
}
