import { getDb } from "../client";
import { newId } from "../id";
import { nowIso } from "../../lib/dates";
import { MAX_CLEANED_BODY, type ProcessedEmailDigest } from "../../lib/emailDigest";
import type {
  EmailCategory,
  EmailDigest,
  EmailTriageStatus,
  ID,
} from "../../types/domain";

export type { ProcessedEmailDigest } from "../../lib/emailDigest";

interface EmailDigestRow {
  id: ID;
  entry_id: string;
  outlook_unread?: number | null;
  conversation_id: string | null;
  thread_count: number;
  sender_name: string;
  sender_email: string | null;
  subject: string;
  received_at: string;
  category: EmailCategory;
  extractive_summary: string;
  cleaned_body: string | null;
  ai_summary: string | null;
  triage_status: EmailTriageStatus;
  linked_project_id: ID | null;
  linked_project_name: string | null;
  created_at: string;
  updated_at: string;
}

const DIGEST_COLUMNS = `
  e.id, e.entry_id, e.outlook_unread, e.conversation_id, e.thread_count, e.sender_name, e.sender_email,
  e.subject, e.received_at, e.category, e.extractive_summary, e.cleaned_body,
  e.ai_summary, e.triage_status, e.linked_project_id, p.name AS linked_project_name,
  e.created_at, e.updated_at
`;

export function rowToEmailDigest(row: EmailDigestRow): EmailDigest {
  return {
    id: row.id,
    entryId: row.entry_id,
    unread: row.outlook_unread == null ? null : row.outlook_unread === 1,
    conversationId: row.conversation_id,
    threadCount: row.thread_count,
    senderName: row.sender_name,
    senderEmail: row.sender_email,
    subject: row.subject,
    receivedAt: row.received_at,
    category: row.category,
    extractiveSummary: row.extractive_summary,
    cleanedBody: row.cleaned_body ?? null,
    aiSummary: row.ai_summary,
    triageStatus: row.triage_status,
    linkedProjectId: row.linked_project_id,
    linkedProjectName: row.linked_project_name ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function upsertDigests(
  items: ProcessedEmailDigest[],
): Promise<{ inserted: number; updated: number }> {
  const db = await getDb();
  const now = nowIso();
  let inserted = 0;
  let updated = 0;

  for (const item of items) {
    const cleanedBody = item.cleanedBody ? item.cleanedBody.slice(0, MAX_CLEANED_BODY) : null;

    // Baris dengan entry_id yang sama persis. Setiap email punya baris
    // tersendiri; thread yang sama tidak digabung ke satu baris lagi.
    const byEntry = await db.select<{ id: ID }[]>(
      "SELECT id FROM email_digests WHERE entry_id = $1",
      [item.entryId],
    );
    const existingId = byEntry[0]?.id ?? null;

    if (existingId) {
      await db.execute(
        "UPDATE email_digests SET entry_id = $2, conversation_id = $3, thread_count = $4, sender_name = $5, sender_email = $6, subject = $7, received_at = $8, category = $9, extractive_summary = $10, cleaned_body = $11, updated_at = $12, outlook_unread = $13, deleted_at = NULL WHERE id = $1",
        [
          existingId,
          item.entryId,
          item.conversationId,
          item.threadCount,
          item.senderName,
          item.senderEmail,
          item.subject,
          item.receivedAt,
          item.category,
          item.extractiveSummary,
          cleanedBody,
          now,
          item.unread == null ? null : Number(item.unread),
        ],
      );
      updated += 1;
    } else {
      await db.execute(
        "INSERT INTO email_digests (id, entry_id, conversation_id, thread_count, sender_name, sender_email, subject, received_at, category, extractive_summary, cleaned_body, ai_summary, triage_status, linked_project_id, created_at, updated_at, deleted_at, outlook_unread) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NULL, 'pending', NULL, $12, $12, NULL, $13)",
        [
          newId(),
          item.entryId,
          item.conversationId,
          item.threadCount,
          item.senderName,
          item.senderEmail,
          item.subject,
          item.receivedAt,
          item.category,
          item.extractiveSummary,
          cleanedBody,
          now,
          item.unread == null ? null : Number(item.unread),
        ],
      );
      inserted += 1;
    }
  }

  return { inserted, updated };
}

export async function listDigests(filter?: {
  category?: EmailCategory | "Semua";
  includeArchived?: boolean;
}): Promise<EmailDigest[]> {
  const db = await getDb();
  const conditions: string[] = ["e.deleted_at IS NULL"];
  const params: unknown[] = [];

  if (!filter?.includeArchived) {
    conditions.push("e.triage_status <> 'archived'");
  }
  if (filter?.category && filter.category !== "Semua") {
    params.push(filter.category);
    conditions.push(`e.category = $${params.length}`);
  }

  const rows = await db.select<EmailDigestRow[]>(
    `SELECT ${DIGEST_COLUMNS}
     FROM email_digests e
     LEFT JOIN projects p ON p.id = e.linked_project_id AND p.deleted_at IS NULL
     WHERE ${conditions.join(" AND ")}
     ORDER BY e.received_at DESC`,
    params,
  );
  return rows.map(rowToEmailDigest);
}

export async function setTriage(id: ID, status: EmailTriageStatus): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE email_digests SET triage_status = $2, updated_at = $3 WHERE id = $1 AND deleted_at IS NULL",
    [id, status, nowIso()],
  );
}

export async function linkProject(id: ID, projectId: ID | null): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE email_digests SET linked_project_id = $2, updated_at = $3 WHERE id = $1 AND deleted_at IS NULL",
    [id, projectId, nowIso()],
  );
}

export async function clearAiSummary(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE email_digests SET ai_summary = NULL, updated_at = $2 WHERE id = $1 AND deleted_at IS NULL",
    [id, nowIso()],
  );
}

export async function saveAiSummary(id: ID, summary: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE email_digests SET ai_summary = $2, updated_at = $3 WHERE id = $1 AND deleted_at IS NULL",
    [id, summary, nowIso()],
  );
}
