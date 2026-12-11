import { getDb } from "../client";
import { addDays } from "../../lib/dates";
import type { LocalDate, ReminderCounts } from "../../types/domain";

interface ReminderCountsRow {
  overdue: number;
  due_this_week: number;
  action_emails: number;
  risky_projects: number;
}

export async function getReminderCounts(today: LocalDate): Promise<ReminderCounts> {
  const db = await getDb();
  const rows = await db.select<ReminderCountsRow[]>(
    `SELECT
       (SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND is_done = 0 AND due_date < $1) AS overdue,
       (SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND is_done = 0 AND due_date BETWEEN $1 AND $2) AS due_this_week,
       (SELECT COUNT(*) FROM email_digests WHERE deleted_at IS NULL AND category = 'Action' AND triage_status = 'pending') AS action_emails,
       (SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL AND lifecycle_status = 'Aktif' AND health_status IN ('Berisiko', 'Terhambat')) AS risky_projects`,
    [today, addDays(today, 6)],
  );
  const row = rows[0];
  return {
    overdue: Number(row?.overdue ?? 0),
    dueThisWeek: Number(row?.due_this_week ?? 0),
    actionEmails: Number(row?.action_emails ?? 0),
    riskyProjects: Number(row?.risky_projects ?? 0),
  };
}
