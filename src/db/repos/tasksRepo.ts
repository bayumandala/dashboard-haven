import { getDb } from "../client";
import { newId } from "../id";
import { nowIso } from "../../lib/dates";
import type {
  ID,
  Importance,
  IsoDateTime,
  LocalDate,
  Task,
  TaskPriority,
} from "../../types/domain";

export class ValidationError extends Error {
  readonly field: string;

  constructor(field: string) {
    super(field);
    this.name = "ValidationError";
    this.field = field;
  }
}

export interface NewTaskInput {
  title: string;
  priority?: TaskPriority;
  dueDate?: LocalDate | null;
  projectId?: ID | null;
  importance?: Importance;
  estMinutes?: number;
}

interface TaskRow {
  id: ID;
  project_id: ID | null;
  source_email_id: ID | null;
  title: string;
  priority: TaskPriority;
  importance: Importance;
  due_date: LocalDate | null;
  est_minutes: number;
  actual_minutes: number;
  is_done: number;
  completed_at: IsoDateTime | null;
  sort_order: number;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
}

export function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    projectId: row.project_id,
    sourceEmailId: row.source_email_id,
    title: row.title,
    priority: row.priority,
    importance: row.importance,
    dueDate: row.due_date,
    estMinutes: row.est_minutes,
    actualMinutes: row.actual_minutes,
    isDone: row.is_done === 1,
    completedAt: row.completed_at,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getTaskById(id: ID): Promise<Task> {
  const db = await getDb();
  const rows = await db.select<TaskRow[]>(
    "SELECT id, project_id, source_email_id, title, priority, importance, due_date, est_minutes, actual_minutes, is_done, completed_at, sort_order, created_at, updated_at FROM tasks WHERE id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) throw new Error("Tugas tidak ditemukan");
  return rowToTask(row);
}

export async function createTask(i: NewTaskInput): Promise<Task> {
  const title = i.title.trim();
  if (!title) throw new ValidationError("title");

  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    "INSERT INTO tasks (id, project_id, source_email_id, title, priority, importance, due_date, est_minutes, actual_minutes, is_done, completed_at, sort_order, created_at, updated_at, deleted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, 0, NULL, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM tasks), $9, $9, NULL)",
    [
      id,
      i.projectId ?? null,
      null,
      title,
      i.priority ?? "Inbox",
      i.importance ?? "Med",
      i.dueDate ?? null,
      i.estMinutes ?? 30,
      now,
    ],
  );
  return getTaskById(id);
}
