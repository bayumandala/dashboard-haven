import { getDb } from "../client";
import { newId } from "../id";
import { addDays, nowIso } from "../../lib/dates";
import type { LocalEventInput } from "../../lib/validation";
import type {
  CalendarEvent,
  EventSource,
  ID,
  IsoDateTime,
  ResponseStatus,
} from "../../types/domain";
import type { NormalizedCalendarEvent } from "../../types/integrations";

export type { NormalizedCalendarEvent } from "../../types/integrations";

interface CalendarEventRow {
  id: ID;
  external_uid: string | null;
  source: EventSource;
  title: string;
  location: string | null;
  meeting_url: string | null;
  body: string | null;
  start_time: IsoDateTime;
  end_time: IsoDateTime;
  is_all_day: number;
  response_status: ResponseStatus;
  last_synced: IsoDateTime | null;
}

const EVENT_COLUMNS =
  "id, external_uid, source, title, location, meeting_url, body, start_time, end_time, is_all_day, response_status, last_synced";

export function rowToEvent(row: CalendarEventRow): CalendarEvent {
  return {
    id: row.id,
    externalUid: row.external_uid,
    source: row.source,
    title: row.title,
    location: row.location,
    meetingUrl: row.meeting_url,
    body: row.body ?? null,
    startTime: row.start_time,
    endTime: row.end_time,
    isAllDay: row.is_all_day === 1,
    responseStatus: row.response_status,
    lastSynced: row.last_synced,
  };
}

function localEventTimes(i: LocalEventInput): { startTime: IsoDateTime; endTime: IsoDateTime } {
  if (i.isAllDay) {
    return {
      startTime: new Date(`${i.date}T00:00:00`).toISOString(),
      endTime: new Date(`${addDays(i.date, 1)}T00:00:00`).toISOString(),
    };
  }
  return {
    startTime: new Date(`${i.date}T${i.startTime}`).toISOString(),
    endTime: new Date(`${i.date}T${i.endTime}`).toISOString(),
  };
}

async function getEventById(id: ID): Promise<CalendarEvent> {
  const db = await getDb();
  const rows = await db.select<CalendarEventRow[]>(
    `SELECT ${EVENT_COLUMNS} FROM calendar_events_cache WHERE id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) throw new Error("Event tidak ditemukan");
  return rowToEvent(row);
}

export async function listEventDotsInRange(
  fromIso: IsoDateTime,
  toIso: IsoDateTime,
): Promise<{ startTime: IsoDateTime; source: EventSource }[]> {
  const db = await getDb();
  const rows = await db.select<{ start_time: string; source: EventSource }[]>(
    "SELECT start_time, source FROM calendar_events_cache WHERE deleted_at IS NULL AND start_time >= $1 AND start_time < $2 ORDER BY start_time",
    [fromIso, toIso],
  );
  return rows.map((row) => ({ startTime: row.start_time as IsoDateTime, source: row.source }));
}

export async function listEventsInRange(
  fromIso: IsoDateTime,
  toIso: IsoDateTime,
): Promise<CalendarEvent[]> {
  const db = await getDb();
  const rows = await db.select<CalendarEventRow[]>(
    `SELECT ${EVENT_COLUMNS} FROM calendar_events_cache WHERE deleted_at IS NULL AND start_time < $2 AND end_time > $1 ORDER BY is_all_day DESC, start_time`,
    [fromIso, toIso],
  );
  return rows.map(rowToEvent);
}

export async function listEventLocations(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select<{ location: string }[]>(
    "SELECT DISTINCT TRIM(location) AS location FROM calendar_events_cache WHERE deleted_at IS NULL AND location IS NOT NULL AND TRIM(location) != '' ORDER BY updated_at DESC LIMIT 30",
  );
  return rows.map((row) => row.location);
}

export async function createLocalEvent(i: LocalEventInput): Promise<CalendarEvent> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  const { startTime, endTime } = localEventTimes(i);
  await db.execute(
    "INSERT INTO calendar_events_cache (id, external_uid, source, title, location, meeting_url, start_time, end_time, is_all_day, response_status, last_synced, created_at, updated_at, deleted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)",
    [
      id,
      null,
      "local",
      i.title.trim(),
      i.location?.trim() ? i.location.trim() : null,
      i.meetingUrl?.trim() ? i.meetingUrl.trim() : null,
      startTime,
      endTime,
      i.isAllDay ? 1 : 0,
      "confirmed",
      null,
      now,
      now,
      null,
    ],
  );
  return getEventById(id);
}

export async function updateLocalEvent(id: ID, i: LocalEventInput): Promise<CalendarEvent> {
  const db = await getDb();
  const { startTime, endTime } = localEventTimes(i);
  await db.execute(
    "UPDATE calendar_events_cache SET title = $1, location = $2, meeting_url = $3, start_time = $4, end_time = $5, is_all_day = $6, updated_at = $7 WHERE id = $8 AND source = 'local'",
    [
      i.title.trim(),
      i.location?.trim() ? i.location.trim() : null,
      i.meetingUrl?.trim() ? i.meetingUrl.trim() : null,
      startTime,
      endTime,
      i.isAllDay ? 1 : 0,
      nowIso(),
      id,
    ],
  );
  return getEventById(id);
}

export async function softDeleteLocalEvent(id: ID): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE calendar_events_cache SET deleted_at = $1, updated_at = $1 WHERE id = $2 AND source = 'local'",
    [now, id],
  );
}

export async function restoreLocalEvent(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE calendar_events_cache SET deleted_at = NULL, updated_at = $1 WHERE id = $2 AND source = 'local' AND deleted_at IS NOT NULL",
    [nowIso(), id],
  );
}

export async function listDeletedLocalEvents(): Promise<
  (CalendarEvent & { deletedAt: IsoDateTime })[]
> {
  const db = await getDb();
  const rows = await db.select<(CalendarEventRow & { deleted_at: IsoDateTime })[]>(
    `SELECT ${EVENT_COLUMNS}, deleted_at FROM calendar_events_cache
     WHERE source = 'local' AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`,
  );
  return rows.map((row) => ({ ...rowToEvent(row), deletedAt: row.deleted_at }));
}

export async function permanentDeleteLocalEvent(id: ID): Promise<void> {
  const db = await getDb();
  await db.execute(
    "DELETE FROM calendar_events_cache WHERE id = $1 AND source = 'local' AND deleted_at IS NOT NULL",
    [id],
  );
}

export async function upsertExternalEvents(
  source: "outlook" | "google",
  events: NormalizedCalendarEvent[],
  range: { from: IsoDateTime; to: IsoDateTime },
): Promise<{ inserted: number; updated: number; removed: number }> {
  const db = await getDb();
  const now = nowIso();

  // Normalisasi kunci (source, external_uid, start_time) agar format ISO stabil.
  const deduped = new Map<string, NormalizedCalendarEvent>();
  for (const event of events) {
    const startTime = new Date(event.startTime).toISOString() as IsoDateTime;
    deduped.set(`${event.externalUid}\u0000${startTime}`, {
      ...event,
      startTime,
      endTime: (new Date(event.endTime) >= new Date(event.startTime)
        ? new Date(event.endTime)
        : new Date(event.startTime)
      ).toISOString() as IsoDateTime,
      title: event.title.trim().slice(0, 300) || "(Tanpa judul)",
      location: event.location?.trim() ? event.location.trim() : null,
      meetingUrl: event.meetingUrl?.trim() ? event.meetingUrl.trim() : null,
      body: event.body?.trim() ? event.body.trim() : null,
    });
  }
  const batch = [...deduped.values()];
  const batchKeys = new Set(
    batch.map((event) => `${event.externalUid}\u0000${event.startTime}`),
  );

  const activeRows = await db.select<
    { id: ID; external_uid: string | null; start_time: IsoDateTime }[]
  >(
    "SELECT id, external_uid, start_time FROM calendar_events_cache WHERE deleted_at IS NULL AND source = $1 AND start_time < $2 AND end_time > $3",
    [source, range.to, range.from],
  );
  const allKeyRows = await db.select<
    { external_uid: string; start_time: IsoDateTime }[]
  >(
    "SELECT external_uid, start_time FROM calendar_events_cache WHERE source = $1 AND external_uid IS NOT NULL",
    [source],
  );
  const existingKeys = new Set(
    allKeyRows.map((row) => `${row.external_uid}\u0000${row.start_time}`),
  );

  let inserted = 0;
  let updated = 0;
  for (const event of batch) {
    const key = `${event.externalUid}\u0000${event.startTime}`;
    if (existingKeys.has(key)) updated += 1;
    else inserted += 1;
    await db.execute(
      "INSERT INTO calendar_events_cache (id, external_uid, source, title, location, meeting_url, body, start_time, end_time, is_all_day, response_status, last_synced, created_at, updated_at, deleted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) ON CONFLICT(source, external_uid, start_time) WHERE external_uid IS NOT NULL DO UPDATE SET title = excluded.title, location = excluded.location, meeting_url = excluded.meeting_url, body = excluded.body, end_time = excluded.end_time, is_all_day = excluded.is_all_day, response_status = excluded.response_status, last_synced = excluded.last_synced, updated_at = excluded.updated_at, deleted_at = NULL",
      [
        newId(),
        event.externalUid,
        source,
        event.title,
        event.location,
        event.meetingUrl,
        event.body,
        event.startTime,
        event.endTime,
        event.isAllDay ? 1 : 0,
        event.responseStatus,
        now,
        now,
        now,
        null,
      ],
    );
  }

  let removed = 0;
  for (const row of activeRows) {
    if (!row.external_uid) continue;
    const key = `${row.external_uid}\u0000${row.start_time}`;
    if (batchKeys.has(key)) continue;
    await db.execute(
      "UPDATE calendar_events_cache SET deleted_at = $1, updated_at = $1 WHERE id = $2 AND source = $3",
      [now, row.id, source],
    );
    removed += 1;
  }

  return { inserted, updated, removed };
}
