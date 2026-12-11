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
  onEdit,
}: {
  event: CalendarEvent;
  onEdit?: (event: CalendarEvent) => void;
}) {
  const kind = eventBarKind(event.source, event.responseStatus);
  const isLocal = event.source === "local";
  const isDeclined = event.responseStatus === "declined";

  return (
    <div
      onClick={isLocal ? () => onEdit?.(event) : undefined}
      className={cn(
        "flex items-stretch gap-2 rounded-[var(--radius-control)] px-1 py-1.5",
        isLocal ? "cursor-pointer hover:bg-sand/60" : "cursor-default",
      )}
    >
      <span className="w-12 shrink-0 pt-0.5 text-sm tabular-nums text-forest-muted">
        {timeLabel(event)}
      </span>
      <span
        aria-hidden="true"
        className={cn("w-[3px] shrink-0 rounded-full", EVENT_BAR_CLASS[kind])}
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-sm text-forest",
            isDeclined && "line-through text-forest-muted",
          )}
        >
          {event.title}
        </p>
        <div className="flex items-center gap-1.5">
          {event.location ? (
            <span className="truncate text-xs text-forest-muted">{event.location}</span>
          ) : null}
          {event.meetingUrl ? (
            <button
              type="button"
              aria-label="Buka link rapat"
              onClick={(e) => {
                e.stopPropagation();
                if (event.meetingUrl) void openUrl(event.meetingUrl);
              }}
              className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-forest-muted hover:bg-sand/60 hover:text-forest"
            >
              <Video size={16} aria-hidden />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
