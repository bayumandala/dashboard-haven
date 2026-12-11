import type { IsoDateTime } from "../../types/domain";
import type { NormalizedCalendarEvent } from "../../types/integrations";

export interface CalendarProvider {
  readonly source: "outlook" | "google";
  isConfigured(): Promise<boolean>;
  fetchEvents(range: { from: IsoDateTime; to: IsoDateTime }): Promise<NormalizedCalendarEvent[]>;
}
