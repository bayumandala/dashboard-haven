import { describe, expect, it } from "vitest";
import type { TaskPriority, TaskWithProject } from "../types/domain";
import { bucketTodayTasks } from "./taskBuckets";

const TODAY = "2026-12-09";

function makeTask(
  patch: Partial<TaskWithProject> & { id: string },
): TaskWithProject {
  return {
    projectId: null,
    sourceEmailId: null,
    title: patch.id,
    priority: "Reguler",
    importance: "Med",
    dueDate: TODAY,
    estMinutes: 30,
    actualMinutes: 0,
    note: null,
    folderPath: null,
    isDone: false,
    completedAt: null,
    sortOrder: 0,
    createdAt: "2026-12-09T00:00:00.000Z",
    updatedAt: "2026-12-09T00:00:00.000Z",
    projectName: null,
    projectCategory: null,
    ...patch,
  };
}

describe("bucketTodayTasks", () => {
  it("keeps first 3 MITs due today and moves the 4th to supporting", () => {
    const rows = ["mit1", "mit2", "mit3", "mit4"].map((id) =>
      makeTask({ id, priority: "MIT" as TaskPriority, dueDate: TODAY }),
    );

    const buckets = bucketTodayTasks(rows, TODAY);

    expect(buckets.mits.map((t) => t.id)).toEqual(["mit1", "mit2", "mit3"]);
    expect(buckets.supporting.map((t) => t.id)).toEqual(["mit4"]);
    expect(buckets.supporting[0]?.isOverdue).toBe(false);
  });

  it("puts overdue Reguler first in supporting with isOverdue true", () => {
    const rows = [
      makeTask({ id: "today-reguler", dueDate: TODAY }),
      makeTask({ id: "overdue-reguler", dueDate: "2026-12-08" }),
    ];

    const buckets = bucketTodayTasks(rows, TODAY);

    expect(buckets.supporting.map((t) => t.id)).toEqual([
      "overdue-reguler",
      "today-reguler",
    ]);
    expect(buckets.supporting[0]?.isOverdue).toBe(true);
    expect(buckets.supporting[1]?.isOverdue).toBe(false);
  });

  it("puts overdue MIT in supporting, not mits", () => {
    const rows = [
      makeTask({ id: "mit-overdue", priority: "MIT", dueDate: "2026-12-08" }),
    ];

    const buckets = bucketTodayTasks(rows, TODAY);

    expect(buckets.mits).toEqual([]);
    expect(buckets.supporting.map((t) => t.id)).toEqual(["mit-overdue"]);
    expect(buckets.supporting[0]?.isOverdue).toBe(true);
  });

  it("puts Inbox without due date in inbox", () => {
    const rows = [
      makeTask({ id: "inbox1", priority: "Inbox", dueDate: null }),
    ];

    const buckets = bucketTodayTasks(rows, TODAY);

    expect(buckets.inbox.map((t) => t.id)).toEqual(["inbox1"]);
    expect(buckets.supporting).toEqual([]);
    expect(buckets.mits).toEqual([]);
  });

  it("puts done Reguler due today last in supporting, not overdue", () => {
    const rows = [
      makeTask({ id: "done-reguler", dueDate: TODAY, isDone: true }),
      makeTask({ id: "open-reguler", dueDate: TODAY }),
    ];

    const buckets = bucketTodayTasks(rows, TODAY);

    expect(buckets.supporting.map((t) => t.id)).toEqual([
      "open-reguler",
      "done-reguler",
    ]);
    const done = buckets.supporting[1];
    expect(done?.isDone).toBe(true);
    expect(done?.isOverdue).toBe(false);
  });

  it("sorts mits, supporting, and inbox by importance (High > Med > Low) then shortest duration", () => {
    const rows = [
      makeTask({ id: "mit-low-15", priority: "MIT", importance: "Low", estMinutes: 15 }),
      makeTask({ id: "mit-high-45", priority: "MIT", importance: "High", estMinutes: 45 }),
      makeTask({ id: "mit-high-10", priority: "MIT", importance: "High", estMinutes: 10 }),

      makeTask({ id: "sup-med-60", importance: "Med", estMinutes: 60 }),
      makeTask({ id: "sup-high-30", importance: "High", estMinutes: 30 }),
      makeTask({ id: "sup-med-15", importance: "Med", estMinutes: 15 }),

      makeTask({ id: "inb-low-5", priority: "Inbox", dueDate: null, importance: "Low", estMinutes: 5 }),
      makeTask({ id: "inb-med-20", priority: "Inbox", dueDate: null, importance: "Med", estMinutes: 20 }),
      makeTask({ id: "inb-high-25", priority: "Inbox", dueDate: null, importance: "High", estMinutes: 25 }),
      makeTask({ id: "inb-high-10", priority: "Inbox", dueDate: null, importance: "High", estMinutes: 10 }),
    ];

    const buckets = bucketTodayTasks(rows, TODAY);

    expect(buckets.mits.map((t) => t.id)).toEqual([
      "mit-high-10",
      "mit-high-45",
      "mit-low-15",
    ]);
    expect(buckets.supporting.map((t) => t.id)).toEqual([
      "sup-high-30",
      "sup-med-15",
      "sup-med-60",
    ]);
    expect(buckets.inbox.map((t) => t.id)).toEqual([
      "inb-high-10",
      "inb-high-25",
      "inb-med-20",
      "inb-low-5",
    ]);
  });
});
