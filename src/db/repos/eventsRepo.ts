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

export interface NormalizedCalendarEvent {
  externalUid: string;
  source: "outlook" | "google";
  title: string;
  location: string | null;
  meetingUrl: string | null;
  startTime: IsoDateTime;
  endTime: IsoDateTime;
  isAllDay: boolean;
  responseStatus: ResponseStatus;
}

interface CalendarEventRow {
  id: ID;
  external_uid: string | null;
  source: EventSource;
  title: string;
  location: string | null;
  meeting_url: string | null;
  start_time: IsoDateTime;
  end_time: IsoDateTime;
  is_all_day: number;
  response_status: ResponseStatus;
  last_synced: IsoDateTime | null;
}

const EVENT_COLUMNS =
  "id, external_uid, source, title, location, meeting_url, start_time, end_time, is_all_day, response_status, last_synced";

export function rowToEvent(row: CalendarEventRow): CalendarEvent {
  return {
    id: row.id,
    externalUid: row.external_uid,
    source: row.source,
    title: row.title,
    location: row.location,
    meetingUrl: row.meeting_url,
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

export async function listEventStartsInRange(
  fromIso: IsoDateTime,
  toIso: IsoDateTime,
): Promise<IsoDateTime[]> {
  const db = await getDb();
  const rows = await db.select<{ start_time: string }[]>(
    "SELECT start_time FROM calendar_events_cache WHERE deleted_at IS NULL AND start_time >= $1 AND start_time < $2",
    [fromIso, toIso],
  );
  return rows.map((row) => row.start_time as IsoDateTime);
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

export async function upsertExternalEvents(
  source: "outlook" | "google",
  events: NormalizedCalendarEvent[],
  range: { from: IsoDateTime; to: IsoDateTime },
): Promise<{ inserted: number; updated: number; removed: number }> {
  void source;
  void events;
  void range;
  throw new Error("M2");
}
