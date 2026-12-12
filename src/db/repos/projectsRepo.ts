import { getDb } from "../client";
import { newId } from "../id";
import { nowIso } from "../../lib/dates";
import { progressPct } from "../../lib/projectMath";
import type {
  HealthStatus,
  ID,
  IsoDateTime,
  LifecycleStatus,
  LocalDate,
  Project,
  ProjectCardData,
  ProjectCategory,
  TaskPriority,
} from "../../types/domain";

export type ProjectFilter = "Kerja" | "Pribadi" | "Semua";

export interface ProjectInput {
  name: string;
  category: ProjectCategory;
  lifecycleStatus?: LifecycleStatus;
  healthStatus?: HealthStatus;
  blockerNote?: string | null;
  deadline?: LocalDate | null;
}

export interface ProjectPatch {
  name?: string;
  category?: ProjectCategory;
  lifecycleStatus?: LifecycleStatus;
  healthStatus?: HealthStatus;
  blockerNote?: string | null;
  deadline?: LocalDate | null;
}

interface ProjectRow {
  id: ID;
  name: string;
  category: ProjectCategory;
  lifecycle_status: LifecycleStatus;
  health_status: HealthStatus;
  blocker_note: string | null;
  deadline: LocalDate | null;
  sort_order: number;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
}

interface ProjectCardRow extends ProjectRow {
  total_tasks: number;
  done_tasks: number;
}

export function rowToProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    lifecycleStatus: row.lifecycle_status,
    healthStatus: row.health_status,
    blockerNote: row.blocker_note,
    deadline: row.deadline,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getProjectById(id: ID): Promise<Project> {
  const db = await getDb();
  const rows = await db.select<ProjectRow[]>(
    "SELECT id, name, category, lifecycle_status, health_status, blocker_note, deadline, sort_order, created_at, updated_at FROM projects WHERE id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) throw new Error("Proyek tidak ditemukan");
  return rowToProject(row);
}

async function listProjectCards(
  lifecycle: LifecycleStatus | "Semua",
  filter: ProjectFilter,
): Promise<ProjectCardData[]> {
  const db = await getDb();
  const rows = await db.select<ProjectCardRow[]>(
    `SELECT p.*, COUNT(t.id) AS total_tasks, COALESCE(SUM(t.is_done),0) AS done_tasks
     FROM projects p LEFT JOIN tasks t ON t.project_id = p.id AND t.deleted_at IS NULL
     WHERE p.deleted_at IS NULL AND ($1 = 'Semua' OR p.category = $1) AND ($2 = 'Semua' OR p.lifecycle_status = $2)
     GROUP BY p.id ORDER BY p.sort_order, (p.deadline IS NULL), p.deadline, p.name`,
    [filter, lifecycle],
  );
  if (rows.length === 0) return [];

  interface NextActionRow {
    id: ID;
    title: string;
    due_date: LocalDate | null;
    priority: TaskPriority;
    project_id: ID;
  }
  const nextRows = await db.select<NextActionRow[]>(
    `SELECT * FROM (
       SELECT t.id, t.title, t.due_date, t.priority, t.project_id,
              ROW_NUMBER() OVER (PARTITION BY t.project_id ORDER BY (t.due_date IS NULL), t.due_date, t.sort_order, t.created_at) AS rn
       FROM tasks t WHERE t.deleted_at IS NULL AND t.is_done = 0
         AND t.project_id IN (SELECT value FROM json_each($1))) WHERE rn = 1`,
    [JSON.stringify(rows.map((r) => r.id))],
  );
  const nextByProject = new Map(
    nextRows.map((r) => [
      r.project_id,
      { id: r.id, title: r.title, dueDate: r.due_date, priority: r.priority },
    ]),
  );

  return rows.map((row) => ({
    ...rowToProject(row),
    totalTasks: row.total_tasks,
    doneTasks: row.done_tasks,
    progressPct: progressPct(row.done_tasks, row.total_tasks),
    nextAction: nextByProject.get(row.id) ?? null,
  }));
}

export async function listActiveProjectCards(
  filter: ProjectFilter,
): Promise<ProjectCardData[]> {
  return listProjectCards("Aktif", filter);
}

export async function listProjectCardsByLifecycle(
  lifecycle: LifecycleStatus | "Semua",
  category: ProjectFilter,
): Promise<ProjectCardData[]> {
  return listProjectCards(lifecycle, category);
}

export async function createProject(i: ProjectInput): Promise<Project> {
  const name = i.name.trim();
  if (!name) throw new Error("Nama proyek wajib diisi");
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  const blockerNote = i.blockerNote?.trim() ? i.blockerNote.trim() : null;
  await db.execute(
    "INSERT INTO projects (id, name, category, lifecycle_status, health_status, blocker_note, deadline, sort_order, created_at, updated_at, deleted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM projects), $8, $8, NULL)",
    [
      id,
      name,
      i.category,
      i.lifecycleStatus ?? "Aktif",
      i.healthStatus ?? "Aman",
      blockerNote,
      i.deadline ?? null,
      now,
    ],
  );
  return getProjectById(id);
}

const PROJECT_PATCH_COLUMNS = {
  name: "name",
  category: "category",
  lifecycleStatus: "lifecycle_status",
  healthStatus: "health_status",
  blockerNote: "blocker_note",
  deadline: "deadline",
} as const;

export async function updateProject(id: ID, patch: ProjectPatch): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, column] of Object.entries(PROJECT_PATCH_COLUMNS)) {
    const raw = patch[key as keyof typeof PROJECT_PATCH_COLUMNS];
    if (raw === undefined) continue;
    const value =
      key === "name" && typeof raw === "string"
        ? raw.trim()
        : key === "blockerNote" && typeof raw === "string"
          ? raw.trim() || null
          : raw;
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }
  if (sets.length === 0) return;
  params.push(nowIso());
  sets.push(`updated_at = $${params.length}`);
  params.push(id);
  const db = await getDb();
  await db.execute(
    `UPDATE projects SET ${sets.join(", ")} WHERE id = $${params.length} AND deleted_at IS NULL`,
    params,
  );
}

export async function reorderProjects(orderedIds: ID[]): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  for (const [index, id] of orderedIds.entries()) {
    await db.execute(
      "UPDATE projects SET sort_order = $2, updated_at = $3 WHERE id = $1 AND deleted_at IS NULL",
      [id, index + 1, now],
    );
  }
}

export async function softDeleteProject(id: ID): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE projects SET deleted_at = $2, updated_at = $2 WHERE id = $1 AND deleted_at IS NULL",
    [id, now],
  );
}

export async function restoreProject(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE projects SET deleted_at = NULL, updated_at = $2 WHERE id = $1 AND deleted_at IS NOT NULL",
    [id, nowIso()],
  );
}

export async function listDeletedProjects(): Promise<
  (Project & { deletedAt: IsoDateTime })[]
> {
  const db = await getDb();
  const rows = await db.select<(ProjectRow & { deleted_at: IsoDateTime })[]>(
    `SELECT id, name, category, lifecycle_status, health_status, blocker_note, deadline, sort_order, created_at, updated_at, deleted_at
     FROM projects WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`,
  );
  return rows.map((row) => ({ ...rowToProject(row), deletedAt: row.deleted_at }));
}

export async function permanentDeleteProject(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM projects WHERE id = $1 AND deleted_at IS NOT NULL", [id]);
}

export async function listProjectsForSelect(): Promise<
  Pick<Project, "id" | "name" | "category">[]
> {
  const db = await getDb();
  const rows = await db.select<
    { id: ID; name: string; category: ProjectCategory }[]
  >(
    "SELECT id, name, category FROM projects WHERE deleted_at IS NULL AND lifecycle_status <> 'Selesai' ORDER BY sort_order, name",
  );
  return rows.map((row) => ({ id: row.id, name: row.name, category: row.category }));
}
