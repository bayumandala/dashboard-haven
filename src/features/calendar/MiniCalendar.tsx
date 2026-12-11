import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { hijriLabel } from "../../lib/hijri";
import { buildMonthGrid, WEEKDAY_LABELS_ID } from "../../lib/monthGrid";
import { addDays, formatLongId, parseLocalDate, todayLocal } from "../../lib/dates";
import { cn } from "../../lib/cn";
import { useUiStore } from "../../stores/uiStore";
import type { LocalDate } from "../../types/domain";
import { useMonthEventDays } from "./useEvents";

const EMPTY_EVENT_DAYS = new Map<LocalDate, number>();

interface ViewMonth {
  year: number;
  month0: number;
}

function monthOf(ld: LocalDate): ViewMonth {
  const d = parseLocalDate(ld);
  return { year: d.getFullYear(), month0: d.getMonth() };
}

function shiftMonth(view: ViewMonth, delta: number): ViewMonth {
  const d = new Date(view.year, view.month0 + delta, 1);
  return { year: d.getFullYear(), month0: d.getMonth() };
}

export function MiniCalendar({ today: todayProp }: { today?: LocalDate }) {
  const today = todayProp ?? todayLocal();
  const selectedDate = useUiStore((s) => s.selectedDate);
  const setSelectedDate = useUiStore((s) => s.setSelectedDate);
  const [view, setView] = useState<ViewMonth>(() => monthOf(selectedDate));
  const cellRefs = useRef<Map<LocalDate, HTMLButtonElement>>(new Map());
  const pendingFocusRef = useRef<LocalDate | null>(null);

  useEffect(() => {
    const next = monthOf(selectedDate);
    setView((prev) =>
      prev.year === next.year && prev.month0 === next.month0 ? prev : next,
    );
  }, [selectedDate]);

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const el = cellRefs.current.get(pendingFocusRef.current);
    if (el) {
      el.focus();
      pendingFocusRef.current = null;
    }
  }, [selectedDate, view]);

  const ym = `${view.year}-${String(view.month0 + 1).padStart(2, "0")}`;
  const { data } = useMonthEventDays(ym);
  const eventDays = data ?? EMPTY_EVENT_DAYS;
  const grid = buildMonthGrid(view.year, view.month0);
  const selectedInGrid = grid.some((c) => c.date === selectedDate);
  const fallbackTabDate = grid.find((c) => c.inMonth)?.date ?? grid[0]?.date;
  const title = format(new Date(view.year, view.month0, 1), "MMMM yyyy", {
    locale: idLocale,
  });

  function selectAndFocus(date: LocalDate): void {
    pendingFocusRef.current = date;
    setSelectedDate(date);
    setView(monthOf(date));
  }

  function goToToday(): void {
    setSelectedDate(today);
    setView(monthOf(today));
  }

  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const key = event.key;
    if (key === "Home") {
      event.preventDefault();
      selectAndFocus(today);
      return;
    }
    const delta =
      key === "ArrowRight"
        ? 1
        : key === "ArrowLeft"
          ? -1
          : key === "ArrowDown"
            ? 7
            : key === "ArrowUp"
              ? -7
              : null;
    if (delta !== null) {
      event.preventDefault();
      selectAndFocus(addDays(selectedDate, delta));
    }
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Bulan sebelumnya"
          onClick={() => setView((v) => shiftMonth(v, -1))}
          className="flex size-11 sm:size-8 items-center justify-center rounded-[var(--radius-day)] transition-colors hover:bg-sand/60 active:bg-sand"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={goToToday}
          aria-label={`${title}, kembali ke hari ini`}
          className="rounded-[var(--radius-control)] px-2 py-1 font-display text-md font-semibold transition-colors hover:bg-sand/60 active:bg-sand"
        >
          {title}
        </button>
        <button
          type="button"
          aria-label="Bulan berikutnya"
          onClick={() => setView((v) => shiftMonth(v, 1))}
          className="flex size-11 sm:size-8 items-center justify-center rounded-[var(--radius-day)] transition-colors hover:bg-sand/60 active:bg-sand"
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>

      <span aria-live="polite" className="sr-only">
        {title}
      </span>

      <div role="grid" aria-label={title} className="flex flex-col gap-0.5" onKeyDown={onGridKeyDown}>
        <div role="row" className="mb-1 grid grid-cols-7 gap-0.5">
          {WEEKDAY_LABELS_ID.map((label) => (
            <div key={label} role="columnheader" className="text-center text-xs text-forest-muted">
              {label}
            </div>
          ))}
        </div>
        {Array.from({ length: Math.ceil(grid.length / 7) }, (_, weekIndex) => (
          <div key={weekIndex} role="row" className="grid grid-cols-7 gap-0.5">
            {grid.slice(weekIndex * 7, weekIndex * 7 + 7).map((cell) => {
              const isSelected = cell.date === selectedDate;
              const isToday = cell.date === today;
              const eventCount = eventDays.get(cell.date) ?? 0;
              const dotCount = Math.min(eventCount, 3);
              const isTabStop = selectedInGrid ? isSelected : cell.date === fallbackTabDate;
              const dayNumber = parseLocalDate(cell.date).getDate();
              return (
                <div key={cell.date} role="gridcell" className="min-w-0">
                  <button
                    ref={(el) => {
                      if (el) cellRefs.current.set(cell.date, el);
                      else cellRefs.current.delete(cell.date);
                    }}
                    type="button"
                    tabIndex={isTabStop ? 0 : -1}
                    aria-pressed={isSelected}
                    aria-current={isToday ? "date" : undefined}
                    aria-label={eventCount > 0 ? `${formatLongId(cell.date)}, ${eventCount} event` : formatLongId(cell.date)}
                    onClick={() => setSelectedDate(cell.date)}
                    className={cn(
                      "relative flex aspect-square max-h-11 sm:max-h-8 w-full min-w-0 items-center justify-center rounded-[var(--radius-day)] text-xs transition-colors",
                      isSelected && isToday
                        ? "bg-sage text-forest font-semibold hover:bg-sage/90 active:bg-sage/80"
                        : isSelected
                          ? "bg-sand/80 text-forest font-semibold hover:bg-sand active:bg-sand-strong"
                          : "hover:bg-sand/60 active:bg-sand",
                      !isSelected && isToday && "border-2 border-sage-strong bg-sage-soft/35 font-extrabold text-forest",
                      !cell.inMonth && !isSelected && !isToday && "text-forest-muted",
                    )}
                  >
                    <span>{dayNumber}</span>
                    {dotCount > 0 ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 items-center gap-0.5"
                      >
                        {Array.from({ length: dotCount }, (_, i) => (
                          <span
                            key={i}
                            className={cn(
                              "size-1 rounded-full",
                              isSelected && isToday ? "bg-forest" : "bg-sage-strong",
                            )}
                          />
                        ))}
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 pl-2.5 pr-1">
        <p className="truncate text-xs text-forest-muted">{hijriLabel(selectedDate)}</p>
        <button
          type="button"
          onClick={goToToday}
          className="shrink-0 rounded-[var(--radius-control)] bg-sage px-2 py-0.5 text-xs font-semibold text-forest transition-colors hover:bg-sage/90 active:bg-sage/80"
        >
          Hari Ini
        </button>
      </div>
    </div>
  );
}

export default MiniCalendar;
