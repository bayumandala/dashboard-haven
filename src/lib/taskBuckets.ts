import type { LocalDate, TaskWithProject, TodayBuckets } from "../types/domain";

export function bucketTodayTasks(
  rows: TaskWithProject[],
  today: LocalDate,
): TodayBuckets {
  const mits: TaskWithProject[] = [];
  const inbox: TaskWithProject[] = [];
  const supporting: TodayBuckets["supporting"] = [];

  for (const row of rows) {
    if (row.priority === "MIT" && row.dueDate === today && mits.length < 3) {
      mits.push(row);
      continue;
    }
    if (row.priority === "Inbox" && row.dueDate === null && !row.isDone) {
      inbox.push(row);
      continue;
    }
    supporting.push({
      ...row,
      isOverdue: !row.isDone && row.dueDate !== null && row.dueDate < today,
    });
  }

  supporting.sort((a, b) => {
    const rank = (t: (typeof supporting)[number]): number =>
      t.isDone ? 2 : t.isOverdue ? 0 : 1;
    return rank(a) - rank(b);
  });

  return { mits, supporting, inbox };
}
