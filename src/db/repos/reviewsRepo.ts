import { getDb } from "../client";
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
