import { useEffect, useState, type KeyboardEvent } from "react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { hijriLabel } from "../../lib/hijri";
import { buildMonthGrid, WEEKDAY_LABELS_ID } from "../../lib/monthGrid";
import { addDays, parseLocalDate, todayLocal } from "../../lib/dates";
import { cn } from "../../lib/cn";
import { useUiStore } from "../../stores/uiStore";
import type { LocalDate } from "../../types/domain";
import { useMonthEventDays } from "./useEvents";

const EMPTY_EVENT_DAYS = new Set<LocalDate>();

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

  useEffect(() => {
    const next = monthOf(selectedDate);
    setView((prev) =>
      prev.year === next.year && prev.month0 === next.month0 ? prev : next,
    );
  }, [selectedDate]);

  const ym = `${view.year}-${String(view.month0 + 1).padStart(2, "0")}`;
  const { data } = useMonthEventDays(ym);
  const eventDays = data ?? EMPTY_EVENT_DAYS;
  const grid = buildMonthGrid(view.year, view.month0);
  const title = format(new Date(view.year, view.month0, 1), "MMMM yyyy", {
    locale: idLocale,
  });

  function goToToday(): void {
    setSelectedDate(today);
    setView(monthOf(today));
  }

  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const key = event.key;
    if (key === "Home") {
      event.preventDefault();
      goToToday();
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
      setSelectedDate(addDays(selectedDate, delta));
    }
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Bulan sebelumnya"
          onClick={() => setView((v) => shiftMonth(v, -1))}
          className="flex size-8 items-center justify-center rounded-[10px] hover:bg-sand/60"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={goToToday}
          className="font-display text-md font-semibold"
        >
          {title}
        </button>
        <button
          type="button"
          aria-label="Bulan berikutnya"
          onClick={() => setView((v) => shiftMonth(v, 1))}
          className="flex size-8 items-center justify-center rounded-[10px] hover:bg-sand/60"
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1" aria-hidden="true">
        {WEEKDAY_LABELS_ID.map((label) => (
          <div key={label} className="text-center text-xs text-forest-muted">
            {label}
          </div>
        ))}
      </div>

      <div role="grid" className="grid grid-cols-7 gap-1" onKeyDown={onGridKeyDown}>
        {grid.map((cell) => {
          const isSelected = cell.date === selectedDate;
          const isToday = cell.date === today;
          const dayNumber = parseLocalDate(cell.date).getDate();
          return (
            <button
              key={cell.date}
              type="button"
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              onClick={() => setSelectedDate(cell.date)}
              className={cn(
                "flex min-h-8 min-w-8 flex-col items-center justify-center gap-0.5 px-1 py-1 text-sm",
                isSelected && "bg-sage text-forest font-semibold rounded-[10px]",
                !isSelected && isToday && "ring-1 ring-sage rounded-[10px]",
                !cell.inMonth && "text-forest-muted/50",
              )}
            >
              <span>{dayNumber}</span>
              {eventDays.has(cell.date) ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1 rounded-full",
                    isSelected ? "bg-forest" : "bg-sage",
                  )}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-xs text-forest-muted">{hijriLabel(selectedDate)}</p>
    </div>
  );
}

export default MiniCalendar;
