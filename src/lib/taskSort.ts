import type { Importance, TaskPriority, TaskWithProject } from "../types/domain";

export type TaskSortKey =
  | "priority"
  | "importance"
  | "estMinutes"
  | "dueDate"
  | "title"
  | "project";

export type SortDir = "asc" | "desc";

const PRIORITY_RANK: Record<TaskPriority, number> = {
  MIT: 0,
  Reguler: 1,
  Inbox: 2,
};

const IMPORTANCE_RANK: Record<Importance, number> = {
  High: 0,
  Med: 1,
  Low: 2,
};

function compareNullableString(
  a: string | null,
  b: string | null,
  dir: SortDir,
  locale = false,
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const cmp = locale ? a.localeCompare(b, "id", { sensitivity: "base" }) : a.localeCompare(b);
  return dir === "asc" ? cmp : -cmp;
}

export function sortTasks(
  tasks: TaskWithProject[],
  sortBy: TaskSortKey,
  dir: SortDir,
): TaskWithProject[] {
  const mult = dir === "asc" ? 1 : -1;
  return [...tasks].sort((a, b) => {
    if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;

    let cmp = 0;
    switch (sortBy) {
      case "priority":
        cmp = (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * mult;
        break;
      case "importance":
        cmp = (IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance]) * mult;
        break;
      case "estMinutes":
        cmp = (a.estMinutes - b.estMinutes) * mult;
        break;
      case "dueDate":
        cmp = compareNullableString(a.dueDate, b.dueDate, dir);
        break;
      case "title":
        cmp = a.title.localeCompare(b.title, "id", { sensitivity: "base" }) * mult;
        break;
      case "project":
        cmp = compareNullableString(a.projectName, b.projectName, dir, true);
        break;
    }

    if (cmp !== 0) return cmp;
    return a.title.localeCompare(b.title, "id", { sensitivity: "base" });
  });
}
