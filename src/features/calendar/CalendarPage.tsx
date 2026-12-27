import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useMinute } from "../../hooks/useMinute";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, MoreHorizontal, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { IconButton } from "../../components/ui/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { TrashDialog } from "../../components/ui/TrashDialog";
import { listEventsInRange } from "../../db/repos/eventsRepo";
import { useToday } from "../../hooks/useToday";
import { cn } from "../../lib/cn";
import { addDays, formatLongId, localDayBoundsUtc, parseLocalDate, toLocalDate } from "../../lib/dates";
import { EVENT_BAR_CLASS, EVENT_CAPSULE_CLASS, eventBarKind } from "../../lib/eventBar";
import { buildMonthGrid, WEEKDAY_LABELS_ID } from "../../lib/monthGrid";
import { useUiStore } from "../../stores/uiStore";
import type { CalendarEvent, LocalDate } from "../../types/domain";
import { EventDetailDialog } from "./EventDetailDialog";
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

interface IndicatorRect {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  animate: boolean;
}

export function CalendarPage() {
  const today = useToday();
  const now = useMinute();
  const storeSelectedDate = useUiStore((s) => s.selectedDate);
  const setSelectedDate = useUiStore((s) => s.setSelectedDate);
  const [mode, setMode] = useState<ViewMode>("month");
  const [anchor, setAnchor] = useState<LocalDate>(storeSelectedDate);
  const [navDir, setNavDir] = useState<1 | -1 | 0>(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogDate, setDialogDate] = useState<LocalDate>(storeSelectedDate);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [viewingEvent, setViewingEvent] = useState<CalendarEvent | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [todayPulseKey, setTodayPulseKey] = useState(0);
  const monthGridRef = useRef<HTMLDivElement | null>(null);
  const monthCellRefs = useRef<Map<LocalDate, HTMLDivElement>>(new Map());
  const prevPeriodRef = useRef<string | null>(null);
  const [indicator, setIndicator] = useState<IndicatorRect>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    visible: false,
    animate: false,
  });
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

  function measureIndicator(animate: boolean): void {
    const container = monthGridRef.current;
    const cell = monthCellRefs.current.get(anchor);
    if (mode !== "month" || !container || !cell) {
      setIndicator((prev) => (prev.visible ? { ...prev, visible: false, animate } : prev));
      return;
    }
    let x = 0;
    let y = 0;
    let node: HTMLElement | null = cell;
    while (node && node !== container) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }
    setIndicator({ x, y, width: cell.offsetWidth, height: cell.offsetHeight, visible: true, animate });
  }

  const measureIndicatorRef = useRef(measureIndicator);
  useLayoutEffect(() => {
    measureIndicatorRef.current = measureIndicator;
  }, [measureIndicator]);

  useLayoutEffect(() => {
    const periodKey = `${mode}-${periodLabel}`;
    const animate = prevPeriodRef.current === periodKey;
    prevPeriodRef.current = periodKey;
    measureIndicatorRef.current(animate);
  }, [anchor, mode, periodLabel]);

  useLayoutEffect(() => {
    const container = monthGridRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => measureIndicatorRef.current(false));
    });
    ro.observe(container);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [mode]);

  function goTo(date: LocalDate, dir: 1 | -1 | 0 = 0): void {
    setNavDir(dir);
    setAnchor(date);
    setSelectedDate(date);
  }

  function goPrev(): void {
    goTo(mode === "month" ? shiftMonths(anchor, -1) : addDays(anchor, -7), -1);
  }

  function goNext(): void {
    goTo(mode === "month" ? shiftMonths(anchor, 1) : addDays(anchor, 7), 1);
  }

  const isViewingToday = anchor === today;

  function goToToday(): void {
    setTodayPulseKey((k) => k + 1);
    goTo(today, 0);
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

  function openDetail(event: CalendarEvent): void {
    setViewingEvent(event);
  }

  function handleDialogOpenChange(open: boolean): void {
    setDialogOpen(open);
    if (!open) setEditingEvent(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 p-3 lg:h-[calc(100dvh-var(--topbar-h))] lg:overflow-hidden">
      <h1 className="sr-only">Kalender</h1>

      <Card compact className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <div className="flex items-center gap-2">
          <Button variant="primary" onClick={() => openCreate(anchor)}>
            <Plus size={15} aria-hidden />
            Tambah Event
          </Button>
          <button
            type="button"
            onClick={goToToday}
            title={isViewingToday ? "Hari ini" : undefined}
            aria-label={
              isViewingToday
                ? "Sedang menampilkan hari ini, klik untuk menyorot tanggal hari ini"
                : "Kembali ke tanggal hari ini"
            }
            className={cn(
              "group relative flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-transparent transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E252E]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F5F0] after:absolute after:-inset-2 after:content-[''] motion-reduce:duration-100 motion-reduce:active:scale-100",
              isViewingToday
                ? "cal-today-btn--here h-11 w-11 active:scale-95 sm:h-9 sm:w-9"
                : "cal-today-btn--away gap-2 px-3 active:scale-[0.96] sm:h-9",
            )}
          >
            {isViewingToday ? (
              <span key="dot" aria-hidden className="cal-today-dot flex">
                <span className="block h-2.5 w-2.5 rounded-full bg-[#5B7F57] ring-[3px] ring-[#8FB28B]/30 transition-transform duration-150 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
              </span>
            ) : (
              <span key="ghost" className="cal-today-ghost inline-flex items-center gap-2">
                <RotateCcw
                  size={16}
                  strokeWidth={2}
                  aria-hidden
                  className="cal-today-icon shrink-0 text-[#4B6B47]"
                />
                <span className="text-sm font-semibold whitespace-nowrap tracking-[0.01em] text-[#1E252E]">
                  Hari ini
                </span>
              </span>
            )}
          </button>
        </div>
        <div className="flex min-w-0 items-center justify-center gap-1 sm:gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton aria-label="Periode sebelumnya" onClick={goPrev} className="sm:size-11!">
                <ChevronLeft aria-hidden="true" className="size-5" />
              </IconButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">Periode sebelumnya</TooltipContent>
          </Tooltip>
          <p
            key={`${mode}-${periodLabel}`}
            className={cn(
              "text-center font-display text-xl font-semibold whitespace-nowrap text-forest sm:text-2xl",
              navDir === 1 && "month-title-next",
              navDir === -1 && "month-title-prev",
            )}
          >
            {periodLabel}
          </p>
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton aria-label="Periode berikutnya" onClick={goNext} className="sm:size-11!">
                <ChevronRight aria-hidden="true" className="size-5" />
              </IconButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">Periode berikutnya</TooltipContent>
          </Tooltip>
        </div>
        <div className="flex items-center justify-self-end gap-2">
          <SegmentedControl
            aria-label="Mode tampilan kalender"
            size="sm"
            value={mode}
            options={[
              { value: "month", label: "Bulan" },
              { value: "week", label: "Minggu" },
            ]}
            onValueChange={setMode}
          />
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Menu kalender"
                aria-haspopup="menu"
                className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest"
              >
                <MoreHorizontal size={18} aria-hidden className="shrink-0" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-52 p-1">
              <div role="menu" aria-label="Menu kalender" className="flex flex-col">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setTrashOpen(true);
                  }}
                  className="flex h-8 items-center gap-2 rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60"
                >
                  <Trash2 size={14} aria-hidden />
                  <span className="flex-1">Agenda Dihapus</span>
                  {deletedEvents.length > 0 ? (
                    <span className="inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-sand px-1.5 text-xs font-semibold text-forest">
                      {deletedEvents.length}
                    </span>
                  ) : null}
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </Card>

      <Card compact className="flex min-h-0 min-w-0 flex-1 flex-col">
        {isPending && !events ? (
          <PanelSkeleton shape="calendar" label="Memuat agenda…"/>
        ) : isError && !events ? (
          <p className="px-4 py-10 text-center text-sm text-danger">Gagal memuat event.</p>
        ) : mode === "month" ? (
          <div role="grid" aria-label={periodLabel} className="flex min-h-0 flex-1 flex-col">
            <div role="row" className="mb-1 grid shrink-0 grid-cols-7 gap-1">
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
            <div
              ref={monthGridRef}
              className="relative isolate grid flex-1 grid-cols-7 gap-1 lg:min-h-0 lg:grid-rows-[repeat(6,minmax(0,1fr))]"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute top-0 left-0 z-0"
                style={{
                  transform: `translate3d(${indicator.x}px, ${indicator.y}px, 0)`,
                  width: indicator.width,
                  height: indicator.height,
                  opacity: indicator.visible ? 1 : 0,
                  transition: indicator.animate
                    ? "transform 210ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease"
                    : "none",
                }}
              >
                <span className="block h-full w-full rounded-[var(--radius-day)] bg-sage-soft/40 shadow-[0_2px_12px_rgba(44,54,46,0.14)]" />
              </span>
              {monthGrid.map((cell) => {
                const dayEvents = eventsByDay.get(cell.date) ?? [];
                const visible = dayEvents.slice(0, 3);
                const extra = dayEvents.length - visible.length;
                const isToday = cell.date === today;
                const isAnchor = cell.date === anchor;
                return (
                  <div
                    key={cell.date}
                    ref={(el) => {
                      if (el) monthCellRefs.current.set(cell.date, el);
                      else monthCellRefs.current.delete(cell.date);
                    }}
                    role="gridcell"
                    aria-label={formatLongId(cell.date)}
                    aria-selected={isAnchor}
                    onClick={() => goTo(cell.date, 0)}
                    className={cn(
                      "cal-cell relative z-10 flex min-h-24 min-w-0 cursor-pointer flex-col gap-1 overflow-hidden rounded-[var(--radius-day)] border border-sand/70 p-1 transition-colors lg:min-h-0",
                      !cell.inMonth && "opacity-35",
                      isToday && isAnchor && "border-sage-strong",
                      isToday && !isAnchor && "border-sage-strong bg-sage-mist",
                    )}
                  >
                    <button
                      key={isToday ? `today-${todayPulseKey}` : undefined}
                      type="button"
                      aria-label={`Pilih tanggal ${formatLongId(cell.date)}`}
                      aria-current={isToday ? "date" : undefined}
                      onClick={e => { e.stopPropagation(); goTo(cell.date, 0); }}
                      className={cn(
                        "pressable self-start rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums text-forest",
                        isToday && "today-pop bg-sage text-forest",
                        isAnchor && "ring-1 ring-forest",
                        
                      )}
                    >
                      {parseLocalDate(cell.date).getDate()}
                    </button>
                    {visible.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        title={event.title}
                        aria-label={`Buka detail agenda: ${event.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetail(event);
                        }}
                        className={cn(
                          "pressable flex min-w-0 items-center gap-1 rounded-[var(--radius-control)] px-1.5 py-0.5 text-left text-xs text-forest transition-colors",
                          EVENT_CAPSULE_CLASS[eventBarKind(event.source, event.responseStatus)],
                        )}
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
                      <span className="px-1 text-xs font-medium text-forest-muted">
                        +{extra} lainnya
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-x-auto">
            <div role="grid" aria-label={periodLabel} className="grid min-w-[42rem] flex-1 grid-cols-7 gap-1 lg:min-h-0 lg:grid-rows-1">
              {weekDays.map((date) => {
                const dayEvents = eventsByDay.get(date) ?? [];
                const allDayEvents = dayEvents.filter((e) => e.isAllDay);
                const timedEvents = dayEvents.filter((e) => !e.isAllDay);
                const isToday = date === today;
                const isAnchor = date === anchor;
                return (
                  <div
                    key={date}
                    role="gridcell"
                    aria-label={formatLongId(date)}
                    aria-selected={isAnchor}
                    onClick={() => goTo(date, 0)}
                    className={cn(
                      "flex min-h-56 min-w-0 cursor-pointer flex-col gap-1 overflow-y-auto rounded-[var(--radius-day)] border border-sand/70 p-1.5 transition-colors hover:bg-sand/40 lg:min-h-0",
                      isToday && isAnchor && "border-sage-strong bg-sage-soft/35",
                      isToday && !isAnchor && "border-sage-strong bg-sage-mist",
                      isAnchor && !isToday && "bg-sage-soft/40",
                    )}
                  >
                    <button type="button" className="flex min-h-9 items-center gap-1.5 rounded-lg px-1 hover:bg-sage-soft"
                      aria-label={`Pilih tanggal ${formatLongId(date)}`} aria-pressed={isAnchor}>
                      <span className="text-xs font-semibold uppercase text-forest-muted">
                        {weekdayFmt.format(parseLocalDate(date)).replace(".", "")}
                      </span>
                      <span
                        className={cn(
                          "text-sm font-semibold text-forest",
                          isToday && isAnchor && "text-sage-strong",
                          isToday && !isAnchor && "text-sage-strong",
                        )}
                        aria-current={isToday ? "date" : undefined}
                      >
                        {parseLocalDate(date).getDate()}
                      </span>
                    </button>
                    {allDayEvents.map((event) => (
                      <WeekEventBlock key={event.id} event={event} onOpen={openDetail} allDay />
                    ))}
                    <DayTimeline date={date} events={timedEvents} now={isToday ? now : null}/>
                    {timedEvents.map(event => (
                      <div key={event.id} className={cn("shrink-0 rounded-lg", isToday && Date.parse(event.startTime) <= now && now < Date.parse(event.endTime) && "bg-sage-soft/60")}>
                        <WeekEventBlock event={event} onOpen={openDetail} />
                      </div>
                    ))}
                    {dayEvents.length === 0 ? (
                      <span className="px-0.5 text-xs text-forest-muted">Kosong</span>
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
      <EventDetailDialog
        event={viewingEvent}
        onOpenChange={(open) => {
          if (!open) setViewingEvent(null);
        }}
        onEdit={openEdit}
      />

      <TrashDialog
        open={trashOpen}
        onOpenChange={setTrashOpen}
        hideTrigger
        label="Agenda Dihapus"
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
      aria-label={`Buka detail agenda: ${event.title}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(event);
      }}
      className={cn(
        "pressable task-row-in flex min-w-0 items-stretch gap-1.5 rounded-[var(--radius-control)] px-1.5 py-1 text-left transition-colors",
        EVENT_CAPSULE_CLASS[kind],
      )}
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
        <span className="block text-xs tabular-nums text-forest-muted">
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
          <span className="block truncate text-xs text-forest-muted">{event.location}</span>
        ) : null}
      </span>
    </button>
  );
}

export default CalendarPage;

function DayTimeline({date, events, now}: {date: LocalDate; events: CalendarEvent[]; now: number | null}) {
  const start = parseLocalDate(date).getTime();
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const position = (time: number) => Math.min(100, Math.max(0, (time - start) * 100 / (end.getTime() - start)));
  return <div className="my-1 shrink-0">
    <div className="relative h-2 rounded-full bg-sand" aria-hidden>
      {events.filter(e => e.responseStatus !== "declined").map(e => {
        const left = position(Date.parse(e.startTime));
        const width = position(Date.parse(e.endTime)) - left;
        return <span key={e.id} className="absolute inset-y-0 rounded-full bg-sage-strong" title={e.title} style={{left:left+"%", width:width+"%"}}/>;
      })}
      {now !== null && <span className="absolute -inset-y-1 w-0.5 bg-danger ring-1 ring-cream" style={{left:position(now)+"%"}}/>}
    </div>
    <div className="mt-1 flex justify-between text-xs tabular-nums text-forest-muted">
      <span>00</span>{now !== null ? <time className="font-bold text-danger" title="Sekarang">{new Date(now).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}</time> : <span>12</span>}<span>24</span>
    </div>
  </div>;
}
