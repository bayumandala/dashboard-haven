import { invalidate } from "../../app/queryClient";
import type { ID, IsoDateTime } from "../../types/domain";
import { getDb } from "../client";
import { nowIso } from "../../lib/dates";
import { addActualMinutes } from "./tasksRepo";

export interface LogSessionInput {
  sessionId: ID;
  taskId: ID | null;
  plannedMinutes: number;
  actualMinutes: number;
  startedAt: IsoDateTime;
  endedAt: IsoDateTime;
  completed: boolean;
}

export type FocusSessionInput = LogSessionInput;

export async function logSession(s: LogSessionInput): Promise<boolean> {
  const db = await getDb();
  const now = nowIso();
  const result = await db.execute(
    "INSERT OR IGNORE INTO focus_sessions (id, task_id, planned_minutes, actual_minutes, started_at, ended_at, completed, created_at, updated_at, deleted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, NULL)",
    [
      s.sessionId,
      s.taskId,
      s.plannedMinutes,
      s.actualMinutes,
      s.startedAt,
      s.endedAt,
      s.completed ? 1 : 0,
      now,
    ],
  );
  const inserted = result.rowsAffected === 1;
  if (inserted && s.taskId) {
    await addActualMinutes(s.taskId, s.actualMinutes);
    invalidate.tasks();
  }
  return inserted;
}
