import type { IsoDateTime, ResponseStatus } from "./domain";

export interface NormalizedCalendarEvent {
  externalUid: string;
  source: "outlook" | "google";
  title: string;
  location: string | null;
  meetingUrl: string | null;
  body: string | null;
  startTime: IsoDateTime;
  endTime: IsoDateTime;
  isAllDay: boolean;
  responseStatus: ResponseStatus;
}

export interface RawEmail {
  entryId: string;
  conversationId: string | null;
  unread?: boolean | null;
  messageClass: string;
  senderName: string;
  senderEmail: string | null;
  subject: string;
  receivedAt: IsoDateTime;
  to: string;
  cc: string;
  importance: 0 | 1 | 2;
  flagStatus: number;
  hasCalendarAttachment: boolean;
  bodyText: string;
}

export type SyncSourceId = "ics-outlook" | "ics-google" | "email-outlook";
export type SyncState = "not_configured" | "ok" | "offline" | "error";

export interface SyncSourceStatus {
  id: SyncSourceId;
  label: string;
  state: SyncState;
  lastSyncedAt: IsoDateTime | null;
  lastError: string | null;
}
