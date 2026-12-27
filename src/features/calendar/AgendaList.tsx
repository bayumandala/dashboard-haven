import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useMinute } from "../../hooks/useMinute";
import { useEffect, useState } from "react";
import { EmptyState } from "../../components/ui/EmptyState";
import { useToday } from "../../hooks/useToday";
import { formatLongId } from "../../lib/dates";
import { cn } from "../../lib/cn";
import type { CalendarEvent, LocalDate } from "../../types/domain";
import { AgendaItem } from "./AgendaItem";
import { useAgenda } from "./useEvents";

export function AgendaList({
  selectedDate,
  onEdit,
  onOpenExternal,
  onSignatureChange,
}: {
  selectedDate: LocalDate;
  onEdit?: (event: CalendarEvent) => void;
  onOpenExternal?: (event: CalendarEvent) => void;
  onSignatureChange?: (signature: string) => void;
}) {
  const today = useToday();
  const { data, isError, isFetching } = useAgenda(selectedDate);

  // Loading hanya ditampilkan bila fetch masih berjalan setelah 180ms
  // dan belum ada data sama sekali; selama itu data sebelumnya tetap tampil.
  const [showLoading, setShowLoading] = useState(false);
  useEffect(() => {
    if (!isFetching) {
      setShowLoading(false);
      return;
    }
    const timer = window.setTimeout(() => setShowLoading(true), 180);
    return () => window.clearTimeout(timer);
  }, [isFetching]);

  const entries = [...(data?.entries() ?? [])]
    .filter(([, events]) => events.length > 0)
    .sort(([a], [b]) => a.localeCompare(b));

  const isEmpty = !isError && entries.length === 0;
  const signature = isError && !data
    ? "error"
    : entries.map(([date, events]) => `${date}:${events.map((e) => e.id).join(",")}`).join("|");

  useEffect(() => {
    onSignatureChange?.(signature);
  }, [signature, onSignatureChange]);

  const now = useMinute();
  const deferredLoading = showLoading && !data;

  return (
    <div aria-busy={showLoading} className="min-h-[96px]">
      {deferredLoading ? (
        <PanelSkeleton shape="list" label="Memuat agenda..."/>
      ) : isError && !data ? (
        <p className="px-4 py-10 text-center text-sm text-danger">Gagal memuat agenda.</p>
      ) : (
        <div key={signature} aria-live="polite">
          {isEmpty ? (
            <EmptyState
              compact
              title="Tidak ada agenda dalam 7 hari"
              description={
                selectedDate !== today ? `Mulai ${formatLongId(selectedDate)}` : undefined
              }
            />
          ) : (
            <div className="flex flex-col gap-4">
              {entries.map(([date, events]) => (
                <section key={date}>
                  <h3
                    className={cn(
                      "mb-1 px-1 text-sm text-forest-muted",
                      date === selectedDate && "font-semibold text-forest",
                    )}
                  >
                    {date === today ? "Hari ini" : formatLongId(date)}
                  </h3>
                  <div className="flex flex-col">
                    {events.map((event, i) => (
                      <div key={event.id}>
                      {date === today && i === events.findIndex(e => !e.isAllDay && Date.parse(e.startTime) > now) &&
                        <div className="my-2 flex items-center gap-2 text-xs font-semibold text-sage-strong">
                          Sekarang · {new Date(now).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                          <span className="h-px flex-1 bg-sage"/>
                        </div>}
                      <AgendaItem
                        now={now}
                        event={event}
                        onEdit={onEdit}
                        onOpenExternal={onOpenExternal}
                      />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
