import { openUrl } from "@tauri-apps/plugin-opener";
import { Video } from "lucide-react";
import { EVENT_BAR_CLASS, eventBarKind } from "../../lib/eventBar";
import { cn } from "../../lib/cn";
import type { CalendarEvent } from "../../types/domain";

const pad2 = (n: number): string => String(n).padStart(2, "0");

function timeLabel(event: CalendarEvent): string {
  if (event.isAllDay) return "Sehari";
  const d = new Date(event.startTime);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function AgendaItem({
  event,
  now = Date.now(),
  onEdit,
  onOpenExternal,
}: {
  now?: number;
  event: CalendarEvent;
  onEdit?: (event: CalendarEvent) => void;
  onOpenExternal?: (event: CalendarEvent) => void;
}) {
  const kind = eventBarKind(event.source, event.responseStatus);
  const isLocal = event.source === "local";
  const isDeclined = event.responseStatus === "declined";

  const start = Date.parse(event.startTime);
  const end = Date.parse(event.endTime);
  const live = !isDeclined && !event.isAllDay && start <= now && now < end;
  const content = (
    <>
      <span className="w-10 shrink-0 pt-0.5 text-xs tabular-nums text-forest-muted">
        {timeLabel(event)}
      </span>
      <span
        aria-hidden="true"
        className={cn("w-[var(--size-agenda-bar)] shrink-0 rounded-full", EVENT_BAR_CLASS[kind])}
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "line-clamp-2 text-sm text-forest",
            isDeclined && "line-through text-forest-muted",
          )}
        >
          {event.title}
        </p>
        {!event.isAllDay && end > start && <span className="block text-xs tabular-nums text-forest-muted">
          {live && "Berlangsung · "}{Math.round((end - start) / 60000)} menit
        </span>}
        {event.location ? (
          <span className="block truncate text-xs text-forest-muted">{event.location}</span>
        ) : null}
      </div>
    </>
  );

  return (
    <div className={cn("drift-from-right flex items-stretch gap-1 rounded-[var(--radius-control)]", live && "bg-sage-mist", end <= now && "text-forest-muted [&_p]:text-forest-muted")}>
      {isLocal ? (
        <button
          type="button"
          onClick={() => (onOpenExternal ?? onEdit)?.(event)}
          aria-label={`Buka detail agenda: ${event.title}`}
          className="flex min-w-0 flex-1 items-stretch gap-2 rounded-[var(--radius-control)] px-1 py-1.5 text-left transition-colors hover:bg-sand/60 active:bg-sand"
        >
          {content}
        </button>
      ) : onOpenExternal ? (
        <button
          type="button"
          onClick={() => onOpenExternal(event)}
          aria-label={`Buka detail agenda: ${event.title}`}
          className="flex min-w-0 flex-1 items-stretch gap-2 rounded-[var(--radius-control)] px-1 py-1.5 text-left transition-colors hover:bg-sand/60 active:bg-sand"
        >
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-stretch gap-2 rounded-[var(--radius-control)] px-1 py-1.5">
          {content}
        </div>
      )}
      {event.meetingUrl ? (
        <button
          type="button"
          aria-label={`Buka link rapat: ${event.title}`}
          onClick={() => {
            if (event.meetingUrl) void openUrl(event.meetingUrl);
          }}
          className="flex size-11 sm:size-8 shrink-0 self-center items-center justify-center rounded-[var(--radius-control)] text-forest-muted transition-colors hover:bg-sand/60 active:bg-sand hover:text-forest"
        >
          <Video size={16} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
