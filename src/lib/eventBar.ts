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
  local: "bg-sage-strong",
  "work-confirmed": "bg-outlook",
  "work-tentative":
    "[background:repeating-linear-gradient(135deg,var(--color-outlook)_0_3px,transparent_3px_6px)]",
  personal: "bg-google",
  declined: "bg-control-border",
};

export const EVENT_SOURCE_DOT_CLASS: Record<EventSource, string> = {
  local: "bg-sage-strong",
  outlook: "bg-outlook",
  google: "bg-google",
};

/** Pilih maks `maxDots` sumber untuk dot tanggal: perwakilan tiap sumber dulu (urutan kemunculan pertama), lalu sisa agenda. */
export function pickEventDotSources(
  sources: readonly EventSource[],
  maxDots = 3,
): EventSource[] {
  if (maxDots <= 0) return [];
  const used = new Set<number>();
  const seen = new Set<EventSource>();
  const picked: EventSource[] = [];
  sources.forEach((source, i) => {
    if (!seen.has(source)) {
      seen.add(source);
      used.add(i);
      picked.push(source);
    }
  });
  for (let i = 0; picked.length < maxDots && i < sources.length; i += 1) {
    if (!used.has(i)) picked.push(sources[i] as EventSource);
  }
  return picked.slice(0, maxDots);
}
