import { describe, expect, it } from "vitest";
import type { TaskWithProject } from "../types/domain";
import { sortTasks } from "./taskSort";

function makeTask(patch: Partial<TaskWithProject> & { id: string }): TaskWithProject {
  return {
    projectId: null,
    sourceEmailId: null,
    title: patch.id,
    priority: "Reguler",
    importance: "Med",
    dueDate: null,
    estMinutes: 30,
    actualMinutes: 0,
    note: null,
    folderPath: null,
    isDone: false,
    completedAt: null,
    sortOrder: 0,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    projectName: null,
    projectCategory: null,
    ...patch,
  };
}

describe("sortTasks", () => {
  it("always keeps done tasks after open tasks", () => {
    const list = [
      makeTask({ id: "a", title: "Alpha", isDone: true }),
      makeTask({ id: "b", title: "Zeta", isDone: false }),
    ];
    expect(sortTasks(list, "title", "asc").map((t) => t.id)).toEqual(["b", "a"]);
  });

  it("sorts by priority, importance, estMinutes, dueDate, title, and project", () => {
    const list = [
      makeTask({ id: "1", priority: "Inbox", importance: "Low", estMinutes: 60, dueDate: "2026-12-22", title: "Charlie", projectName: "Zeta" }),
      makeTask({ id: "2", priority: "MIT", importance: "High", estMinutes: 15, dueDate: "2026-12-19", title: "Alpha", projectName: "Beta" }),
      makeTask({ id: "3", priority: "Reguler", importance: "Med", estMinutes: 30, dueDate: null, title: "Bravo", projectName: null }),
    ];
    expect(sortTasks(list, "priority", "asc").map((t) => t.id)).toEqual(["2", "3", "1"]);
    expect(sortTasks(list, "priority", "desc").map((t) => t.id)).toEqual(["1", "3", "2"]);
    expect(sortTasks(list, "importance", "asc").map((t) => t.id)).toEqual(["2", "3", "1"]);
    expect(sortTasks(list, "estMinutes", "asc").map((t) => t.id)).toEqual(["2", "3", "1"]);
    expect(sortTasks(list, "estMinutes", "desc").map((t) => t.id)).toEqual(["1", "3", "2"]);
    expect(sortTasks(list, "dueDate", "asc").map((t) => t.id)).toEqual(["2", "1", "3"]);
    expect(sortTasks(list, "dueDate", "desc").map((t) => t.id)).toEqual(["1", "2", "3"]);
    expect(sortTasks(list, "title", "asc").map((t) => t.id)).toEqual(["2", "3", "1"]);
    expect(sortTasks(list, "project", "asc").map((t) => t.id)).toEqual(["2", "1", "3"]);
    expect(sortTasks(list, "project", "desc").map((t) => t.id)).toEqual(["1", "2", "3"]);
  });
});
