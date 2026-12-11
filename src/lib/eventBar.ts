import type { EventSource, ResponseStatus } from "../types/domain";

export type EventBarKind =
  | "local"
  | "work-confirmed"
  | "work-tentative"
  | "personal"
  | "declined";

export function eventBarKind(source: EventSource, status: ResponseStatus): EventBarKind {
  if (status === "declined") return "declined";
  if (source === "local") return "local";
  if (source === "outlook") {
    return status === "tentative" ? "work-tentative" : "work-confirmed";
  }
  return "personal";
}

export const EVENT_BAR_CLASS: Record<EventBarKind, string> = {
  local: "bg-sage-soft",
  "work-confirmed": "bg-sage",
  "work-tentative":
    "[background:repeating-linear-gradient(135deg,var(--color-sage)_0_3px,transparent_3px_6px)]",
  personal: "bg-event-personal",
  declined: "bg-sand",
};
