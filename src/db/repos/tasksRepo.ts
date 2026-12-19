import { getDb } from "../client";
import { newId } from "../id";
import { addDays, localDayBoundsUtc, nowIso } from "../../lib/dates";
import type {
  ID,
  Importance,
  IsoDateTime,
  LocalDate,
  ProjectCategory,
  Task,
  TaskPriority,
  TaskWithProject,
} from "../../types/domain";

export class ValidationError extends Error {
  readonly field: string;

  constructor(field: string) {
    super(field);
    this.name = "ValidationError";
    this.field = field;
  }
}

export class MitSlotsFullError extends Error {
  constructor() {
    super("Slot MIT penuh (maks 3). Turunkan salah satu dulu.");
    this.name = "MitSlotsFullError";
  }
}

export interface TaskPatch {
  title?: string;
  priority?: TaskPriority;
  importance?: Importance;
  dueDate?: LocalDate | null;
  estMinutes?: number;
  projectId?: ID | null;
  note?: string | null;
  folderPath?: string | null;
}

export interface NewTaskInput {
  title: string;
  priority?: TaskPriority;
  dueDate?: LocalDate | null;
  projectId?: ID | null;
  sourceEmailId?: ID | null;
  importance?: Importance;
  estMinutes?: number;
  note?: string | null;
  folderPath?: string | null;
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
  note: string | null;
  folder_path: string | null;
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
    note: row.note ?? null,
    folderPath: row.folder_path ?? null,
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
    "SELECT id, project_id, source_email_id, title, priority, importance, due_date, est_minutes, actual_minutes, note, folder_path, is_done, completed_at, sort_order, created_at, updated_at FROM tasks WHERE id = $1",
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
  const note = i.note?.trim() ? i.note.trim() : null;
  const folderPath = i.folderPath?.trim() ? i.folderPath.trim() : null;
  await db.execute(
    "INSERT INTO tasks (id, project_id, source_email_id, title, priority, importance, due_date, est_minutes, actual_minutes, note, folder_path, is_done, completed_at, sort_order, created_at, updated_at, deleted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9, $10, 0, NULL, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM tasks), $11, $11, NULL)",
    [
      id,
      i.projectId ?? null,
      i.sourceEmailId ?? null,
      title,
      i.priority ?? "Inbox",
      i.importance ?? "Med",
      i.dueDate ?? null,
      i.estMinutes ?? 30,
      note,
      folderPath,
      now,
    ],
  );
  return getTaskById(id);
}

interface TaskWithProjectRow extends TaskRow {
  project_name: string | null;
  project_category: ProjectCategory | null;
}

export async function listTodayRows(today: LocalDate): Promise<TaskWithProject[]> {
  const db = await getDb();
  const { startUtc, endUtc } = localDayBoundsUtc(today);
  const rows = await db.select<TaskWithProjectRow[]>(
    `SELECT t.*, p.name AS project_name, p.category AS project_category
     FROM tasks t LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
     WHERE t.deleted_at IS NULL AND (
       (t.priority = 'Inbox' AND t.due_date IS NULL AND t.is_done = 0)
       OR (t.due_date IS NOT NULL AND t.due_date <= $1 AND t.is_done = 0)
       OR (t.is_done = 1 AND t.due_date <= $1 AND t.completed_at >= $2 AND t.completed_at < $3))
     ORDER BY t.sort_order, t.created_at`,
    [today, startUtc, endUtc],
  );
  return rows.map((row) => ({
    ...rowToTask(row),
    projectName: row.project_name,
    projectCategory: row.project_category,
  }));
}

export interface TaskListFilters {
  status?: "all" | "open" | "done";
  priority?: TaskPriority | "ALL";
  projectId?: ID | "ALL" | "NONE";
  search?: string;
}

export async function listAllTasks(
  filters: TaskListFilters = {},
): Promise<TaskWithProject[]> {
  const db = await getDb();
  const conditions: string[] = ["t.deleted_at IS NULL"];
  const params: unknown[] = [];

  if (filters.status === "open") conditions.push("t.is_done = 0");
  else if (filters.status === "done") conditions.push("t.is_done = 1");

  if (filters.priority && filters.priority !== "ALL") {
    params.push(filters.priority);
    conditions.push(`t.priority = $${params.length}`);
  }

  if (filters.projectId === "NONE") {
    conditions.push("t.project_id IS NULL");
  } else if (filters.projectId && filters.projectId !== "ALL") {
    params.push(filters.projectId);
    conditions.push(`t.project_id = $${params.length}`);
  }

  const search = filters.search?.trim();
  if (search) {
    params.push(`%${search.replace(/([\\%_])/g, "\\$1")}%`);
    conditions.push(`t.title LIKE $${params.length} ESCAPE '\\'`);
  }

  const rows = await db.select<TaskWithProjectRow[]>(
    `SELECT t.*, p.name AS project_name, p.category AS project_category
     FROM tasks t LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
     WHERE ${conditions.join(" AND ")}
     ORDER BY t.is_done ASC, t.due_date IS NULL ASC, t.due_date ASC, t.updated_at DESC`,
    params,
  );
  return rows.map((row) => ({
    ...rowToTask(row),
    projectName: row.project_name,
    projectCategory: row.project_category,
  }));
}

export async function listProjectTasks(projectId: ID): Promise<Task[]> {
  const db = await getDb();
  const rows = await db.select<TaskRow[]>(
    "SELECT id, project_id, source_email_id, title, priority, importance, due_date, est_minutes, actual_minutes, note, folder_path, is_done, completed_at, sort_order, created_at, updated_at FROM tasks WHERE deleted_at IS NULL AND project_id = $1 ORDER BY is_done, (due_date IS NULL), due_date, sort_order, created_at",
    [projectId],
  );
  return rows.map(rowToTask);
}

export async function setTaskDone(id: ID, done: boolean): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE tasks SET is_done = $2, completed_at = $3, updated_at = $4 WHERE id = $1 AND deleted_at IS NULL",
    [id, done ? 1 : 0, done ? now : null, now],
  );
}

export async function promoteToMit(id: ID, today: LocalDate): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ c: number }[]>(
    "SELECT COUNT(*) AS c FROM tasks WHERE priority = 'MIT' AND due_date = $1 AND deleted_at IS NULL AND id <> $2",
    [today, id],
  );
  if ((rows[0]?.c ?? 0) >= 3) throw new MitSlotsFullError();
  await db.execute(
    "UPDATE tasks SET priority = 'MIT', due_date = $2, updated_at = $3 WHERE id = $1 AND deleted_at IS NULL",
    [id, today, nowIso()],
  );
}

export async function demoteToSupporting(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE tasks SET priority = 'Reguler', updated_at = $2 WHERE id = $1 AND deleted_at IS NULL",
    [id, nowIso()],
  );
}

export async function moveToToday(id: ID, today: LocalDate): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE tasks SET priority = CASE WHEN priority = 'Inbox' THEN 'Reguler' ELSE priority END, due_date = $2, updated_at = $3 WHERE id = $1 AND deleted_at IS NULL",
    [id, today, nowIso()],
  );
}

const TASK_PATCH_COLUMNS = {
  title: "title",
  priority: "priority",
  importance: "importance",
  dueDate: "due_date",
  estMinutes: "est_minutes",
  projectId: "project_id",
  note: "note",
  folderPath: "folder_path",
} as const;

export async function updateTask(id: ID, patch: TaskPatch): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, column] of Object.entries(TASK_PATCH_COLUMNS)) {
    const value = patch[key as keyof typeof TASK_PATCH_COLUMNS];
    if (value === undefined) continue;
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }
  if (sets.length === 0) return;
  params.push(nowIso());
  sets.push(`updated_at = $${params.length}`);
  params.push(id);
  const db = await getDb();
  await db.execute(
    `UPDATE tasks SET ${sets.join(", ")} WHERE id = $${params.length} AND deleted_at IS NULL`,
    params,
  );
}

export async function addActualMinutes(taskId: ID, minutes: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE tasks SET actual_minutes = actual_minutes + $2, updated_at = $3 WHERE id = $1 AND deleted_at IS NULL",
    [taskId, minutes, nowIso()],
  );
}

export async function listUnfinishedForClose(today: LocalDate): Promise<TaskWithProject[]> {
  const db = await getDb();
  const rows = await db.select<TaskWithProjectRow[]>(
    `SELECT t.*, p.name AS project_name, p.category AS project_category
     FROM tasks t LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
     WHERE t.deleted_at IS NULL AND t.is_done = 0 AND t.due_date IS NOT NULL
       AND t.due_date <= $1 AND t.priority IN ('MIT', 'Reguler')
     ORDER BY t.due_date, t.sort_order, t.created_at`,
    [today],
  );
  return rows.map((row) => ({
    ...rowToTask(row),
    projectName: row.project_name,
    projectCategory: row.project_category,
  }));
}

export async function deferToTomorrow(id: ID, today: LocalDate): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE tasks SET due_date = $2, updated_at = $3 WHERE id = $1 AND deleted_at IS NULL",
    [id, addDays(today, 1), nowIso()],
  );
}

export async function returnToBacklog(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE tasks SET due_date = NULL, priority = CASE WHEN project_id IS NULL THEN 'Inbox' ELSE 'Reguler' END, updated_at = $2 WHERE id = $1 AND deleted_at IS NULL",
    [id, nowIso()],
  );
}

export async function softDeleteTask(id: ID): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE tasks SET deleted_at = $2, updated_at = $2 WHERE id = $1 AND deleted_at IS NULL",
    [id, now],
  );
}

export async function restoreTask(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE tasks SET deleted_at = NULL, updated_at = $2 WHERE id = $1 AND deleted_at IS NOT NULL",
    [id, nowIso()],
  );
}

export async function listDeletedTasks(): Promise<
  (TaskWithProject & { deletedAt: IsoDateTime })[]
> {
  const db = await getDb();
  const rows = await db.select<(TaskWithProjectRow & { deleted_at: IsoDateTime })[]>(
    `SELECT t.*, p.name AS project_name, p.category AS project_category
     FROM tasks t LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
     WHERE t.deleted_at IS NOT NULL
     ORDER BY t.deleted_at DESC`,
  );
  return rows.map((row) => ({
    ...rowToTask(row),
    projectName: row.project_name,
    projectCategory: row.project_category,
    deletedAt: row.deleted_at,
  }));
}

export async function permanentDeleteTask(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM tasks WHERE id = $1 AND deleted_at IS NOT NULL", [id]);
}
