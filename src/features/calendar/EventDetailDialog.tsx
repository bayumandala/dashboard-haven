import { ExternalLink, Map, MapPin, Pencil } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { toast } from "sonner";
import { Dialog } from "../../components/ui/Dialog";
import type { CalendarEvent, ResponseStatus } from "../../types/domain";

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function openExternalSafe(url: string): Promise<void> {
  if (!isSafeHttpUrl(url)) {
    toast.error("Tautan tidak valid atau protokol tidak didukung.");
    return;
  }
  try {
    await openUrl(url);
  } catch {
    toast.error("Gagal membuka tautan eksternal.");
  }
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

function timeLabel(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

const SOURCE_LABEL: Record<CalendarEvent["source"], string> = {
  outlook: "Outlook",
  google: "Google",
  local: "Lokal",
};

const STATUS_LABEL: Record<ResponseStatus, string> = {
  confirmed: "Terkonfirmasi",
  tentative: "Tentatif",
  declined: "Ditolak",
};

const SOURCE_TAG: Record<CalendarEvent["source"], { className: string; dotClassName: string }> = {
  local: { className: "bg-sage-soft/70 text-sage-strong", dotClassName: "bg-sage-strong" },
  outlook: { className: "bg-outlook/25 text-outlook-deep", dotClassName: "bg-outlook" },
  google: { className: "bg-google/25 text-google-deep", dotClassName: "bg-google" },
};

const SOURCE_HOME_URL: Record<"outlook" | "google", string> = {
  outlook: "https://outlook.office.com/calendar/view/workweek/",
  google: "https://calendar.google.com/calendar/u/0/r/week",
};

export function EventDetailDialog({
  event,
  onOpenChange,
  onEdit,
}: {
  event: CalendarEvent | null;
  onOpenChange: (open: boolean) => void;
  onEdit?: (event: CalendarEvent) => void;
}) {
  if (!event) return null;

  const start = new Date(event.startTime);
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
  })
    .format(start)
    .replace(",", "");
  const timeRange = event.isAllDay
    ? "Sehari penuh"
    : `${timeLabel(event.startTime)} - ${timeLabel(event.endTime)}`;
  const ended = new Date(event.endTime).getTime() < Date.now();
  const statusLabel =
    event.responseStatus === "confirmed" && ended ? "Selesai" : STATUS_LABEL[event.responseStatus];
  const sourceTag = SOURCE_TAG[event.source];
  const sourceUrl =
    event.source === "outlook" || event.source === "google"
      ? (event.meetingUrl ?? SOURCE_HOME_URL[event.source])
      : null;

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={event.title}
      description={`${dateLabel} · ${timeRange}`}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${sourceTag.className}`}
          >
            <span aria-hidden className={`size-2 rounded-full ${sourceTag.dotClassName}`} />
            {SOURCE_LABEL[event.source]}
          </span>
          <span className="inline-flex items-center rounded-full bg-sand px-2.5 py-1 text-xs font-semibold text-forest-muted">
            {statusLabel}
          </span>
        </div>

        {event.location ? (
          <p className="flex items-center gap-2 text-sm text-forest">
            <MapPin size={16} aria-hidden className="shrink-0 text-forest-muted" />
            <span className="min-w-0">{event.location}</span>
          </p>
        ) : null}

        {event.body || event.source !== "local" ? (
          <>
            <hr className="border-sand" />
            <div className="max-h-64 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-forest">
              {event.body ?? (
                <span className="text-forest-muted">
                  Isi undangan belum tersedia untuk event ini. Jalankan sinkronisasi ulang untuk
                  memuatnya.
                </span>
              )}
            </div>
          </>
        ) : null}

        {sourceUrl || event.location || (onEdit && event.source === "local") ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {sourceUrl ? (
              <button
                type="button"
                onClick={() => void openExternalSafe(sourceUrl)}
                className={`pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${sourceTag.className}`}
              >
                <ExternalLink size={14} aria-hidden />
                {event.source === "outlook" ? "Open in Outlook" : "Open in Google"}
              </button>
            ) : null}
            {event.location ? (
              <button
                type="button"
                onClick={() =>
                  void openExternalSafe(
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location as string)}`,
                  )
                }
                className="pressable inline-flex items-center gap-1.5 rounded-full bg-sand px-3 py-1.5 text-sm font-semibold text-forest transition-colors hover:bg-sand-strong"
              >
                <Map size={14} aria-hidden />
                Map
              </button>
            ) : null}
            {onEdit && event.source === "local" ? (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onEdit(event);
                }}
                className="pressable inline-flex items-center gap-1.5 rounded-full bg-sage px-3 py-1.5 text-sm font-semibold text-cream transition-colors hover:bg-sage-strong"
              >
                <Pencil size={14} aria-hidden />
                Edit
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
