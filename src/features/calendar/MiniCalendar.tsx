import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { hijriLabel } from "../../lib/hijri";
import { buildMonthGrid, WEEKDAY_LABELS_ID } from "../../lib/monthGrid";
import { addDays, formatLongId, parseLocalDate, todayLocal } from "../../lib/dates";
import { cn } from "../../lib/cn";
import { useUiStore } from "../../stores/uiStore";
import { EVENT_SOURCE_DOT_CLASS, pickEventDotSources } from "../../lib/eventBar";
import type { EventSource, LocalDate } from "../../types/domain";
import { useMonthEventDays } from "./useEvents";

const EMPTY_EVENT_DAYS = new Map<LocalDate, EventSource[]>();

interface ViewMonth {
  year: number;
  month0: number;
}

interface IndicatorRect {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  animate: boolean;
}

/** State atomik bulan + animasi; direction sticky, animTick monotonik naik hanya saat bulan berubah. */
interface MonthViewState extends ViewMonth {
  direction: -1 | 0 | 1;
  animTick: number;
  isRapid: boolean;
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
  const [monthState, setMonthState] = useState<MonthViewState>(() => {
    const m = monthOf(selectedDate);
    return { year: m.year, month0: m.month0, direction: 0, animTick: 0, isRapid: false };
  });
  const [todayPulseKey, setTodayPulseKey] = useState(0);
  const cellRefs = useRef<Map<LocalDate, HTMLButtonElement>>(new Map());
  const gridRef = useRef<HTMLDivElement | null>(null);
  const pendingFocusRef = useRef<LocalDate | null>(null);

  const [hijriState, setHijriState] = useState<{ date: LocalDate; dir: -1 | 0 | 1 }>(() => ({
    date: selectedDate,
    dir: 0,
  }));
  if (hijriState.date !== selectedDate) {
    setHijriState({
      date: selectedDate,
      dir: selectedDate > hijriState.date ? 1 : -1,
    });
  }
  const monthRef = useRef(monthState);
  const lastNavAtRef = useRef(0);

  function goToMonth(next: ViewMonth): boolean {
    const prev = monthRef.current;
    if (prev.year === next.year && prev.month0 === next.month0) return false;
    const now = performance.now();
    const isRapid = lastNavAtRef.current > 0 && now - lastNavAtRef.current < 200;
    lastNavAtRef.current = now;
    const diff = next.year * 12 + next.month0 - (prev.year * 12 + prev.month0);
    const nextState: MonthViewState = {
      year: next.year,
      month0: next.month0,
      direction: diff > 0 ? 1 : -1,
      animTick: prev.animTick + 1,
      isRapid,
    };
    monthRef.current = nextState;
    setMonthState(nextState);
    return true;
  }

  function handlePrevMonth(): void {
    const cur = monthRef.current;
    goToMonth(shiftMonth({ year: cur.year, month0: cur.month0 }, -1));
  }

  function handleNextMonth(): void {
    const cur = monthRef.current;
    goToMonth(shiftMonth({ year: cur.year, month0: cur.month0 }, 1));
  }

  useEffect(() => {
    goToMonth(monthOf(selectedDate));
    // goToMonth membaca monthRef (selalu terbaru); hanya berjalan saat tanggal terpilih berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const el = cellRefs.current.get(pendingFocusRef.current);
    if (el) {
      el.focus();
      pendingFocusRef.current = null;
    }
  }, [selectedDate, monthState]);

  const { direction: monthDirection, animTick, isRapid } = monthState;
  const ym = `${monthState.year}-${String(monthState.month0 + 1).padStart(2, "0")}`;
  const { data } = useMonthEventDays(ym);
  const eventDays = data ?? EMPTY_EVENT_DAYS;
  const grid = buildMonthGrid(monthState.year, monthState.month0);
  const selectedInGrid = grid.some((c) => c.date === selectedDate);
  const selectedCellIndex = grid.findIndex((c) => c.date === selectedDate);
  const fallbackTabDate = grid.find((c) => c.inMonth)?.date ?? grid[0]?.date;
  const title = format(new Date(monthState.year, monthState.month0, 1), "MMMM yyyy", {
    locale: idLocale,
  });
  const todayMonth = monthOf(today);
  const isViewingToday =
    monthState.year === todayMonth.year &&
    monthState.month0 === todayMonth.month0 &&
    selectedDate === today;

  const [indicator, setIndicator] = useState<IndicatorRect>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    visible: false,
    animate: false,
  });
  const prevAnimTickRef = useRef<number | null>(null);
  const lastRectRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);

  function measureIndicator(animate: boolean, skipIfUnchanged = false): void {
    const container = gridRef.current;
    const btn = cellRefs.current.get(selectedDate);
    if (!container || !btn || !selectedInGrid) {
      setIndicator((prev) => (prev.visible ? { ...prev, visible: false, animate } : prev));
      return;
    }
    let x = 0;
    let y = 0;
    let node: HTMLElement | null = btn;
    while (node && node !== container) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }
    const rect = { x, y, width: btn.offsetWidth, height: btn.offsetHeight };
    const last = lastRectRef.current;
    if (
      skipIfUnchanged &&
      last &&
      last.x === rect.x &&
      last.y === rect.y &&
      last.width === rect.width &&
      last.height === rect.height
    ) {
      return;
    }
    lastRectRef.current = rect;
    setIndicator({ ...rect, visible: true, animate });
  }

  const measureIndicatorRef = useRef(measureIndicator);
  useLayoutEffect(() => {
    measureIndicatorRef.current = measureIndicator;
  });

  useLayoutEffect(() => {
    const instant = prevAnimTickRef.current === null || animTick !== prevAnimTickRef.current;
    prevAnimTickRef.current = animTick;
    measureIndicatorRef.current(!instant);
    if (!instant) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      // Ukur ulang setelah baris hasil remount benar-benar terpasang,
      // lalu aktifkan kembali transisi untuk klik tanggal berikutnya.
      measureIndicatorRef.current(false);
      raf2 = requestAnimationFrame(() => setIndicator((prev) => ({ ...prev, animate: true })));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [selectedDate, animTick, todayPulseKey, selectedInGrid]);

  useLayoutEffect(() => {
    const container = gridRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      measureIndicatorRef.current(false, true);
      raf = requestAnimationFrame(() => setIndicator((prev) => ({ ...prev, animate: true })));
    });
    ro.observe(container);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  function selectAndFocus(date: LocalDate): void {
    pendingFocusRef.current = date;
    setSelectedDate(date);
    goToMonth(monthOf(date));
  }

  function goToToday(): void {
    setTodayPulseKey((k) => k + 1);
    setSelectedDate(today);
    goToMonth(monthOf(today));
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
          onClick={handlePrevMonth}
          className="flex size-11 sm:size-8 items-center justify-center rounded-full transition-all duration-150 hover:bg-forest/[0.07] active:scale-90 active:duration-100 active:bg-forest/[0.07] motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={goToToday}
          aria-label={`${title}, kembali ke hari ini`}
          className="rounded-[var(--radius-control)] px-2 py-1 font-display text-md font-semibold transition-colors hover:bg-sand/60 active:bg-sand"
        >
          <span
            key={`cal-title-${animTick}`}
            className={cn(
              "inline-block",
              monthDirection === 1 && "month-title-next",
              monthDirection === -1 && "month-title-prev",
              isRapid && "month-title-rapid",
            )}
          >
            {title}
          </span>
        </button>
        <button
          type="button"
          aria-label="Bulan berikutnya"
          onClick={handleNextMonth}
          className="flex size-11 sm:size-8 items-center justify-center rounded-full transition-all duration-150 hover:bg-forest/[0.07] active:scale-90 active:duration-100 active:bg-forest/[0.07] motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>

      <span aria-live="polite" aria-atomic="true" className="sr-only">
        {title}
      </span>

      <div
        ref={gridRef}
        role="grid"
        aria-label={title}
        className="relative isolate -mx-1 flex flex-col gap-0.5 px-1 [overflow-x:clip]"
        onKeyDown={onGridKeyDown}
      >
        <span
          aria-hidden
          className="cal-indicator pointer-events-none absolute top-0 left-0 z-0"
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
          <span
            key={animTick}
            className={cn(
              "block h-full w-full rounded-[var(--radius-day)] transition-colors duration-200",
              selectedDate === today ? "rounded-full bg-sage" : "bg-sage-mist ring-1 ring-inset ring-forest",
              monthDirection === 1 && "month-wave-next",
              monthDirection === -1 && "month-wave-prev",
              isRapid && "month-wave-rapid",
            )}
            style={
              monthDirection !== 0 && selectedCellIndex >= 0
                ? ({
                    "--month-delay": `${isRapid ? 0 : Math.floor(selectedCellIndex / 7) * 15}ms`,
                  } as CSSProperties)
                : undefined
            }
          />
        </span>
        <div role="row" className="mb-1 grid grid-cols-7 gap-0.5">
          {WEEKDAY_LABELS_ID.map((label) => (
            <div key={label} role="columnheader" className="text-center text-xs text-forest-muted">
              {label}
            </div>
          ))}
        </div>
        {Array.from({ length: Math.ceil(grid.length / 7) }, (_, weekIndex) => (
          <div
            key={`cal-row-${animTick}-${weekIndex}`}
            role="row"
            className={cn(
              "relative z-10 grid grid-cols-7 gap-0.5",
              monthDirection === 1 && "month-wave-next",
              monthDirection === -1 && "month-wave-prev",
              isRapid && "month-wave-rapid",
            )}
            style={
              monthDirection !== 0
                ? ({ "--month-delay": `${isRapid ? 0 : weekIndex * 15}ms` } as CSSProperties)
                : undefined
            }
          >
            {grid.slice(weekIndex * 7, weekIndex * 7 + 7).map((cell) => {
              const isSelected = cell.date === selectedDate;
              const isToday = cell.date === today;
              const eventSources = eventDays.get(cell.date) ?? [];
              const eventCount = eventSources.length;
              const dotSources = pickEventDotSources(eventSources, 3);
              const isTabStop = selectedInGrid ? isSelected : cell.date === fallbackTabDate;
              const dayNumber = parseLocalDate(cell.date).getDate();
              return (
                <div key={cell.date} role="gridcell" aria-selected={isSelected} className="min-w-0">
                  <button
                    key={isToday ? `today-${todayPulseKey}` : undefined}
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
                      "cal-date-btn relative z-20 flex aspect-square max-h-11 sm:max-h-8 w-full min-w-0 items-center justify-center rounded-[var(--radius-day)] bg-transparent text-xs transition-[color,background-color,border-color,transform] duration-200 active:scale-95 active:duration-[80ms] motion-reduce:transition-none motion-reduce:active:scale-100",
                      isSelected
                        ? "text-forest font-bold"
                        : !isToday && "cal-cell",
                      !isSelected && isToday && "rounded-full border border-sage-strong bg-sage font-extrabold text-forest ease-out",
                      isToday && "today-pop",
                      !cell.inMonth && !isSelected && !isToday && "text-forest-muted",
                    )}
                  >
                    <span>{dayNumber}</span>
                    {dotSources.length > 0 ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 items-center gap-0.5"
                      >
                        {dotSources.map((source, i) => (
                          <span
                            key={i}
                            className={cn(
                              "size-1 rounded-full",
                              EVENT_SOURCE_DOT_CLASS[source],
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

      <div className="mt-2.5 flex min-h-[36px] items-center justify-between gap-2 border-t border-[#e1ddc8]/70 pt-2.5">
        <div className="min-w-0 flex-1 overflow-y-clip">
          <p
            key={selectedDate}
            className={cn(
              "hijri-fade truncate text-xs text-forest-muted",
              hijriState.dir === 1 && "hijri-up",
              hijriState.dir === -1 && "hijri-down",
            )}
          >
            {hijriLabel(selectedDate)}
          </p>
        </div>
        <div className="relative flex h-[28px] shrink-0 items-center justify-end">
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
              "group relative flex shrink-0 items-center justify-center rounded-lg bg-transparent transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E252E]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F5F0] after:absolute after:-inset-2 after:content-[''] motion-reduce:duration-100 motion-reduce:active:scale-100",
              isViewingToday
                ? "cal-today-btn--here h-7 w-7 active:scale-95"
                : "cal-today-btn--away -mr-2 h-[28px] gap-1.5 px-2 active:scale-[0.96]",
            )}
          >
            {isViewingToday ? (
              <span key="dot" aria-hidden className="cal-today-dot flex">
                <span className="block h-2 w-2 rounded-full bg-[#5B7F57] ring-[3px] ring-[#8FB28B]/30 transition-transform duration-150 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
              </span>
            ) : (
              <span key="ghost" className="cal-today-ghost inline-flex items-center gap-1.5">
                <RotateCcw
                  size={13}
                  strokeWidth={2}
                  aria-hidden
                  className="cal-today-icon shrink-0 text-[#4B6B47]"
                />
                <span className="text-xs font-semibold whitespace-nowrap tracking-[0.01em] text-[#1E252E]">
                  Hari ini
                </span>
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default MiniCalendar;
