import { getDb } from "../client";
import { newId } from "../id";
import { nowIso } from "../../lib/dates";
import type { DailyReview, ID, IsoDateTime, LocalDate } from "../../types/domain";

interface DailyReviewRow {
  id: ID;
  review_date: LocalDate;
  energy_score: number | null;
  focus_score: number | null;
  daily_win: string | null;
  adjustment_note: string | null;
  closed_at: IsoDateTime | null;
}

export function rowToDailyReview(row: DailyReviewRow): DailyReview {
  return {
    id: row.id,
    reviewDate: row.review_date,
    energyScore: row.energy_score,
    focusScore: row.focus_score,
    dailyWin: row.daily_win,
    adjustmentNote: row.adjustment_note,
    closedAt: row.closed_at,
  };
}

export async function getReview(date: LocalDate): Promise<DailyReview | null> {
  const db = await getDb();
  const rows = await db.select<DailyReviewRow[]>(
    `SELECT * FROM daily_reviews
     WHERE deleted_at IS NULL AND review_date = $1`,
    [date],
  );
  const row = rows[0];
  return row ? rowToDailyReview(row) : null;
}

export type ReviewPatch = Partial<
  Pick<DailyReview, "energyScore" | "focusScore" | "dailyWin" | "adjustmentNote" | "closedAt">
>;

const REVIEW_COLUMNS = {
  energyScore: "energy_score",
  focusScore: "focus_score",
  dailyWin: "daily_win",
  adjustmentNote: "adjustment_note",
  closedAt: "closed_at",
} as const;

export async function upsertReview(date: LocalDate, patch: ReviewPatch): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  const params: unknown[] = [newId(), date];
  const columns: string[] = ["id", "review_date"];
  const placeholders: string[] = ["$1", "$2"];
  const sets: string[] = [];

  for (const [key, column] of Object.entries(REVIEW_COLUMNS)) {
    const value = patch[key as keyof typeof REVIEW_COLUMNS];
    if (value === undefined) continue;
    params.push(value);
    columns.push(column);
    placeholders.push(`$${params.length}`);
    sets.push(`${column} = excluded.${column}`);
  }

  params.push(now, now);
  columns.push("created_at", "updated_at");
  placeholders.push(`$${params.length - 1}`, `$${params.length}`);
  sets.push("updated_at = excluded.updated_at", "deleted_at = NULL");

  await db.execute(
    `INSERT INTO daily_reviews (${columns.join(", ")}) VALUES (${placeholders.join(", ")})
     ON CONFLICT(review_date) DO UPDATE SET ${sets.join(", ")}`,
    params,
  );
}

export async function listReviewsInRange(
  from: LocalDate,
  to: LocalDate,
): Promise<DailyReview[]> {
  const db = await getDb();
  const rows = await db.select<DailyReviewRow[]>(
    `SELECT * FROM daily_reviews
     WHERE deleted_at IS NULL
       AND review_date >= $1
       AND review_date <= $2
     ORDER BY review_date DESC`,
    [from, to],
  );
  return rows.map(rowToDailyReview);
}

export async function getPreviousReview(
  today: LocalDate,
): Promise<DailyReview | null> {
  const db = await getDb();
  const rows = await db.select<DailyReviewRow[]>(
    `SELECT * FROM daily_reviews
     WHERE deleted_at IS NULL
       AND review_date < $1
       AND adjustment_note IS NOT NULL
       AND trim(adjustment_note) <> ''
     ORDER BY review_date DESC
     LIMIT 1`,
    [today],
  );
  const row = rows[0];
  return row ? rowToDailyReview(row) : null;
}
