import { useMemo, useState } from "react";
import { toast } from "sonner";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { TrashDialog } from "../../components/ui/TrashDialog";
import { listEventsInRange } from "../../db/repos/eventsRepo";
import { useToday } from "../../hooks/useToday";
import { cn } from "../../lib/cn";
import { addDays, formatLongId, localDayBoundsUtc, parseLocalDate, toLocalDate } from "../../lib/dates";
import { EVENT_BAR_CLASS, eventBarKind } from "../../lib/eventBar";
import { hijriLabel } from "../../lib/hijri";
import { buildMonthGrid, WEEKDAY_LABELS_ID } from "../../lib/monthGrid";
import { useUiStore } from "../../stores/uiStore";
import type { CalendarEvent, LocalDate } from "../../types/domain";
import { EventDialog } from "./EventDialog";
import {
  useDeletedLocalEvents,
  usePermanentDeleteLocalEvent,
  useRestoreLocalEvent,
} from "./useEvents";

const pad2 = (n: number): string => String(n).padStart(2, "0");

function timeLabel(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function shiftMonths(ld: LocalDate, delta: number): LocalDate {
  const d = parseLocalDate(ld);
  const target = new Date(d.getFullYear(), d.getMonth() + delta, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), maxDay));
  return toLocalDate(target);
}

function weekStartOf(ld: LocalDate): LocalDate {
  const offset = (parseLocalDate(ld).getDay() + 6) % 7;
  return addDays(ld, -offset);
}

const monthYearFmt = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" });
const dayMonthFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long" });
const weekdayFmt = new Intl.DateTimeFormat("id-ID", { weekday: "short" });

function weekLabel(start: LocalDate, end: LocalDate): string {
  const s = parseLocalDate(start);
  const e = parseLocalDate(end);
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
    return `${s.getDate()} – ${dayMonthFmt.format(e)} ${e.getFullYear()}`;
  }
  return `${dayMonthFmt.format(s)} – ${dayMonthFmt.format(e)} ${e.getFullYear()}`;
}

type ViewMode = "month" | "week";

export function CalendarPage() {
  const today = useToday();
  const storeSelectedDate = useUiStore((s) => s.selectedDate);
  const setSelectedDate = useUiStore((s) => s.setSelectedDate);
  const [mode, setMode] = useState<ViewMode>("month");
  const [anchor, setAnchor] = useState<LocalDate>(storeSelectedDate);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogDate, setDialogDate] = useState<LocalDate>(storeSelectedDate);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const { data: deletedEvents = [] } = useDeletedLocalEvents();
  const restoreLocalEvent = useRestoreLocalEvent();
  const permanentDeleteLocalEvent = usePermanentDeleteLocalEvent();

  const anchorDate = parseLocalDate(anchor);
  const monthGrid = useMemo(
    () => buildMonthGrid(anchorDate.getFullYear(), anchorDate.getMonth()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [anchor],
  );
  const weekStart = weekStartOf(anchor);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const rangeStart = mode === "month" ? (monthGrid[0]?.date ?? anchor) : weekStart;
  const rangeEnd = mode === "month" ? (monthGrid[41]?.date ?? anchor) : weekDays[6] ?? anchor;

  const { data: events, isPending, isError } = useQuery({
    queryKey: ["events", "range", rangeStart, rangeEnd] as const,
    queryFn: () =>
      listEventsInRange(
        localDayBoundsUtc(rangeStart).startUtc,
        localDayBoundsUtc(addDays(rangeEnd, 1)).startUtc,
      ),
    placeholderData: keepPreviousData,
  });

  const eventsByDay = useMemo(() => {
    const byDay = new Map<LocalDate, CalendarEvent[]>();
    for (const event of events ?? []) {
      const startDay = toLocalDate(new Date(event.startTime));
      const endTimeMs = new Date(event.endTime).getTime();
      const startMs = new Date(event.startTime).getTime();
      const lastDay =
        endTimeMs > startMs
          ? toLocalDate(new Date(endTimeMs - 1))
          : startDay;
      let day = startDay < rangeStart ? rangeStart : startDay;
      const stop = lastDay > rangeEnd ? rangeEnd : lastDay;
      while (day <= stop) {
        const list = byDay.get(day);
        if (list) list.push(event);
        else byDay.set(day, [event]);
        day = addDays(day, 1);
      }
    }
    for (const list of byDay.values()) {
      list.sort((a, b) => {
        if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
        return a.startTime.localeCompare(b.startTime);
      });
    }
    return byDay;
  }, [events, rangeStart, rangeEnd]);

  const periodLabel =
    mode === "month"
      ? monthYearFmt.format(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1))
      : weekLabel(weekStart, rangeEnd);

  function goTo(date: LocalDate): void {
    setAnchor(date);
    setSelectedDate(date);
  }

  function goPrev(): void {
    goTo(mode === "month" ? shiftMonths(anchor, -1) : addDays(anchor, -7));
  }

  function goNext(): void {
    goTo(mode === "month" ? shiftMonths(anchor, 1) : addDays(anchor, 7));
  }

  function openCreate(date: LocalDate): void {
    setEditingEvent(null);
    setDialogDate(date);
    setDialogOpen(true);
  }

  function openEdit(event: CalendarEvent): void {
    setEditingEvent(event);
    setDialogDate(toLocalDate(new Date(event.startTime)));
    setDialogOpen(true);
  }

  function handleDialogOpenChange(open: boolean): void {
    setDialogOpen(open);
    if (!open) setEditingEvent(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-semibold text-forest">Calendar</h1>
        <Button variant="primary" onClick={() => openCreate(anchor)}>
          + Tambah Event
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" aria-label="Periode sebelumnya" onClick={goPrev}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Button>
        <Button variant="soft" onClick={() => goTo(today)}>
          Hari Ini
        </Button>
        <Button variant="ghost" aria-label="Periode berikutnya" onClick={goNext}>
          <ChevronRight aria-hidden="true" className="size-4" />
        </Button>
        <div className="min-w-0">
          <p className="font-display text-base font-semibold text-forest">{periodLabel}</p>
          <p className="text-xs text-forest-muted">{hijriLabel(anchor)}</p>
        </div>
        <div className="ml-auto flex items-center gap-1 rounded-[var(--radius-control)] border border-sand bg-cream p-1">
          <Button
            variant={mode === "month" ? "primary" : "ghost"}
            aria-pressed={mode === "month"}
            onClick={() => setMode("month")}
          >
            Bulan
          </Button>
          <Button
            variant={mode === "week" ? "primary" : "ghost"}
            aria-pressed={mode === "week"}
            onClick={() => setMode("week")}
          >
            Minggu
          </Button>
        </div>
      </div>

      <Card compact className="min-w-0">
        {isPending && !events ? (
          <p className="px-4 py-10 text-center text-sm text-forest-muted" role="status">
            Memuat event…
          </p>
        ) : isError && !events ? (
          <p className="px-4 py-10 text-center text-sm text-danger">Gagal memuat event.</p>
        ) : mode === "month" ? (
          <div role="grid" aria-label={periodLabel}>
            <div role="row" className="mb-1 grid grid-cols-7 gap-1">
              {WEEKDAY_LABELS_ID.map((label) => (
                <div
                  key={label}
                  role="columnheader"
                  className="text-center text-xs font-semibold text-forest-muted"
                >
                  {label}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthGrid.map((cell) => {
                const dayEvents = eventsByDay.get(cell.date) ?? [];
                const visible = dayEvents.slice(0, 3);
                const extra = dayEvents.length - visible.length;
                const isToday = cell.date === today;
                const isAnchor = cell.date === anchor;
                return (
                  <div
                    key={cell.date}
                    role="gridcell"
                    aria-label={formatLongId(cell.date)}
                    onClick={() => openCreate(cell.date)}
                    className={cn(
                      "flex min-h-24 min-w-0 cursor-pointer flex-col gap-1 rounded-[var(--radius-day)] border border-sand/70 p-1 transition-colors hover:bg-sand/40 sm:min-h-28",
                      !cell.inMonth && "opacity-60",
                      isToday && "border-sage-strong bg-sage-soft/30",
                      isAnchor && !isToday && "bg-sage-soft/40",
                    )}
                  >
                    <button
                      type="button"
                      aria-label={`Tambah event pada ${formatLongId(cell.date)}`}
                      aria-current={isToday ? "date" : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        openCreate(cell.date);
                      }}
                      className={cn(
                        "self-start rounded px-1 text-xs font-semibold text-forest",
                        isToday && "text-sage-strong",
                      )}
                    >
                      {parseLocalDate(cell.date).getDate()}
                    </button>
                    {visible.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        title={event.title}
                        aria-label={`Edit event: ${event.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(event);
                        }}
                        className="flex min-w-0 items-center gap-1 rounded-[var(--radius-control)] bg-sage-soft/60 px-1 py-0.5 text-left text-[11px] text-forest transition-colors hover:bg-sage-soft"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "h-3 w-1 shrink-0 rounded-full",
                            EVENT_BAR_CLASS[eventBarKind(event.source, event.responseStatus)],
                            event.responseStatus === "tentative" && "bg-outlook/40",
                          )}
                        />
                        <span
                          className={cn(
                            "truncate",
                            event.responseStatus === "declined" && "text-forest-muted line-through",
                          )}
                        >
                          {event.title}
                        </span>
                      </button>
                    ))}
                    {extra > 0 ? (
                      <span className="px-1 text-[11px] font-medium text-forest-muted">
                        +{extra} lainnya
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div role="grid" aria-label={periodLabel} className="grid min-w-[42rem] grid-cols-7 gap-1">
              {weekDays.map((date) => {
                const dayEvents = eventsByDay.get(date) ?? [];
                const allDayEvents = dayEvents.filter((e) => e.isAllDay);
                const timedEvents = dayEvents.filter((e) => !e.isAllDay);
                const isToday = date === today;
                return (
                  <div
                    key={date}
                    role="gridcell"
                    aria-label={formatLongId(date)}
                    onClick={() => openCreate(date)}
                    className={cn(
                      "flex min-h-56 min-w-0 cursor-pointer flex-col gap-1 rounded-[var(--radius-day)] border border-sand/70 p-1.5 transition-colors hover:bg-sand/40",
                      isToday && "border-sage-strong bg-sage-soft/30",
                    )}
                  >
                    <div className="flex items-baseline gap-1.5 px-0.5">
                      <span className="text-[11px] font-semibold uppercase text-forest-muted">
                        {weekdayFmt.format(parseLocalDate(date)).replace(".", "")}
                      </span>
                      <span
                        className={cn("text-sm font-semibold text-forest", isToday && "text-sage-strong")}
                        aria-current={isToday ? "date" : undefined}
                      >
                        {parseLocalDate(date).getDate()}
                      </span>
                    </div>
                    {allDayEvents.map((event) => (
                      <WeekEventBlock key={event.id} event={event} onOpen={openEdit} allDay />
                    ))}
                    {allDayEvents.length > 0 && timedEvents.length > 0 ? (
                      <hr className="border-sand" />
                    ) : null}
                    {timedEvents.map((event) => (
                      <WeekEventBlock key={event.id} event={event} onOpen={openEdit} />
                    ))}
                    {dayEvents.length === 0 ? (
                      <span className="px-0.5 text-[11px] text-forest-muted">Kosong</span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <EventDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        selectedDate={dialogDate}
        event={editingEvent}
      />

      <div className="flex justify-end pt-2">
        <TrashDialog
          label="Sampah Event Lokal"
          description="Pulihkan event lokal yang terhapus atau hapus secara permanen."
          items={deletedEvents.map((event) => ({
            id: event.id,
            title: event.title,
            meta: toLocalDate(new Date(event.startTime)),
            deletedAt: event.deletedAt,
          }))}
          onRestore={(id) =>
            restoreLocalEvent.mutate(id, {
              onSuccess: () => toast.success("Event lokal dipulihkan"),
              onError: () => toast.error("Gagal memulihkan event lokal"),
            })
          }
          onPermanentDelete={(id) =>
            permanentDeleteLocalEvent.mutate(id, {
              onSuccess: () => toast.success("Event lokal dihapus permanen"),
              onError: () => toast.error("Gagal menghapus event lokal secara permanen"),
            })
          }
          busy={restoreLocalEvent.isPending || permanentDeleteLocalEvent.isPending}
        />
      </div>
    </div>
  );
}

function WeekEventBlock({
  event,
  onOpen,
  allDay = false,
}: {
  event: CalendarEvent;
  onOpen: (event: CalendarEvent) => void;
  allDay?: boolean;
}) {
  const kind = eventBarKind(event.source, event.responseStatus);
  return (
    <button
      type="button"
      aria-label={`Edit event: ${event.title}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(event);
      }}
      className="flex min-w-0 items-stretch gap-1.5 rounded-[var(--radius-control)] bg-sage-soft/50 px-1.5 py-1 text-left transition-colors hover:bg-sage-soft"
    >
      <span
        aria-hidden="true"
        className={cn(
          "w-1 shrink-0 self-stretch rounded-full",
          EVENT_BAR_CLASS[kind],
          event.responseStatus === "tentative" && "bg-outlook/40",
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] tabular-nums text-forest-muted">
          {allDay || event.isAllDay
            ? "Sehari penuh"
            : `${timeLabel(event.startTime)} – ${timeLabel(event.endTime)}`}
        </span>
        <span
          className={cn(
            "block truncate text-xs font-medium text-forest",
            event.responseStatus === "declined" && "text-forest-muted line-through",
          )}
        >
          {event.title}
        </span>
        {event.location ? (
          <span className="block truncate text-[11px] text-forest-muted">{event.location}</span>
        ) : null}
      </span>
    </button>
  );
}

export default CalendarPage;
