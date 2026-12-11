import { getDb } from "../client";
import type { IsoDateTime } from "../../types/domain";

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
