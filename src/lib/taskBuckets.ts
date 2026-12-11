import type { Importance, LocalDate, TaskWithProject, TodayBuckets } from "../types/domain";

const IMPORTANCE_RANK: Record<Importance, number> = {
  High: 0,
  Med: 1,
  Low: 2,
};

function compareByImportanceAndDuration(a: TaskWithProject, b: TaskWithProject): number {
  const impDiff = IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance];
  if (impDiff !== 0) return impDiff;
  return a.estMinutes - b.estMinutes;
}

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

  mits.sort(compareByImportanceAndDuration);

  supporting.sort((a, b) => {
    const rank = (t: (typeof supporting)[number]): number =>
      t.isDone ? 2 : t.isOverdue ? 0 : 1;
    const rankDiff = rank(a) - rank(b);
    if (rankDiff !== 0) return rankDiff;
    return compareByImportanceAndDuration(a, b);
  });

  inbox.sort(compareByImportanceAndDuration);

  return { mits, supporting, inbox };
}
